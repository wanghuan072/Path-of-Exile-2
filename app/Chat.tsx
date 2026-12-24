"use client";
import {
  useMemo,
  useLayoutEffect,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import { cardHref, cardIndex, cardKinds, matchCards, type AnswerCard } from "./answer-cards";
import { revealEnd, revealStops } from "./chat-reveal";
import { createPortal } from "react-dom";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  ArrowUp,
  ArrowUpRight,
  BowArrow,
  Shield,
  Gem,
  ScrollText,
  Expand,
  ImageIcon,
  History,
  MessageSquare,
  Minimize,
  Plus,
  Minus,
  X,
  Copy,
  ThumbsUp,
  ThumbsDown,
  Eye,
  Trash2,
} from "lucide-react";
import { createAuthClient } from "better-auth/react";
import { pageQuestions, type Starters } from "./chat-starters";
import type { config } from "./db";
import { compareItems, type Values } from "./compare";
import { compactText, conversationPatch, recentContext } from "./chat-context";
import { dailyLimit, monthlyPlan } from "./billing/plan";
import { englishStatName, playerError } from "./player-language";
import { ConfirmDialog } from "./ConfirmDialog";
import { mergeChats } from "./chat-sync";
import s from "./site.module.css";
import { citationView, stripEvidenceTags } from "./game-search";
type WebSource = {url:string;title:string};
type TurnStats = {
  searchState: string;
  providerSourcesCited: number;
  filteredMarkers?:number; mappingErrors?:number;
  forumFound?: number;
  forumCited?: number;
  claimChecks?:{matched:number;unknown:number;removed:number};
  independentFound?:number;independentCited?:number;
  feedbackFound?:number;feedbackCited?:number;
  archiveFound?: number;
  archiveCited?: number;
  firstPass: string;
  stepsFilled?: number;
  modelCalls?: number;
  elapsedMs: number;
  tokens?: number;
};
type Msg = {
  screenshot?: boolean;
  attempt?: string;
  role: "user" | "assistant";
  content: string;
  items?: [Values, Values];
  rows?: ReturnType<typeof compareItems>;
  follow?: string[];
  followWithHistory?: boolean;
  degraded?: boolean;
  research?: {totalCited?:number;turnStats?:TurnStats; trace?:string; outcome:string; providerSearches?:number; providerAvailable?:number; recent?:number; returned:number; included:number; hosts:string[]; wiki?:number; guides?:number; skills?:number; community?:number; sources?:WebSource[]};
  answeredAt?: string;
  feedback?: string;
  receipt?: string;
  failure?: string;
  pending?: boolean;
};
type Context = { id: string; name: string };
type AccessPrompt = {
  loginRequired: boolean;
  resetsAt?: string;
};

const homeQuestions = [
  "Which Ranger ascendancy fits my playstyle?",
  "How can I survive longer in maps?",
  "How does Ice Shot work?",
  "What changed in the latest patch?",
];
type Settings = ReturnType<typeof config>;
type Session = {
  sessionId?:string;
  snapshot?: string;
  patch?: string | null;
  messages: Msg[];
  draft: string;
  prefilled?: boolean;
  starters?: Starters;
  context: Context[];
  stage?: string;
  gear?: string[]; // Older tabs expect this field in stored sessions.
};
const sessionId=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,"0")).join("");
const fresh = (initial=false): Session => ({
  sessionId:initial ? undefined : sessionId(),
  messages: [],
  draft: "",
  context: [],
  gear: [],
});
const example: Msg[] = [
  {
    role: "user",
    content: "I keep dying to lightning damage. Which ring should I use?",
  },
  {
    role: "assistant",
    content:
      "If lightning resistance is your priority, the Topaz Ring adds 18 percentage points at the cost of 4 maximum life. Check your current resistance and cap before judging the benefit.",
    rows: compareItems(
      { "Lightning resistance": 8, "Maximum life": 42 },
      { "Lightning resistance": 26, "Maximum life": 38 },
    ),
  },
];
function ReplyFeedback({receipt, value, onSaved}: {
  receipt:string; value?:string; onSaved:(feedback:string)=>void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function rate(choice:string) {
    if (saving) return;
    const next = value === choice ? "" : choice;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/feedback", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:receipt, rating:next === "helpful" ? 1 : next ? -1 : 0}),
        keepalive:true,
      });
      if (response.status===404) return setError("Feedback is unavailable for this reply.");
      if (response.status===401) return setError("Sign in to rate this reply.");
      if (!response.ok || !(await response.json()).ok) throw Error();
      onSaved(next);
    } catch {
      setError("Couldn’t save feedback. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <span className={s.replyFeedback} role="group" aria-label="Rate this answer" aria-busy={saving}>
      {(["helpful","unhelpful"] as const).map(choice=>{
        const Icon = choice === "helpful" ? ThumbsUp : ThumbsDown;
        const label = choice === "helpful" ? "Helpful" : "Not helpful";
        return <button key={choice} type="button" data-vote={choice}
          aria-pressed={value===choice} disabled={saving}
          title={value===choice ? "Remove feedback" : label}
          onClick={()=>void rate(choice)}>
          <Icon size={15} aria-hidden="true" />{label}
        </button>;
      })}
      {error && <small role="alert">{error}</small>}
    </span>
  );
}

let indexRequest: Promise<ReturnType<typeof cardIndex>> | undefined;
function useAnswerCards(body:string,writing:boolean,imageQuestion?:string) {
  const [index,setIndex]=useState<ReturnType<typeof cardIndex>>();
  useEffect(()=>{
    if(writing || index)return;
    let active=true;
    indexRequest ??= fetch("/api/assistant-skills?catalog=2&v=4").then(async response=>{
      if(!response.ok)throw Error();
      return cardIndex(await response.json());
    });
    const request=indexRequest;
    void request.then(value=>{if(active)setIndex(value);}).catch(()=>{
      if(indexRequest===request)indexRequest=undefined;
    });
    return ()=>{active=false;};
  },[writing,index]);
  return useMemo(()=>!writing && index ? matchCards(index,body.trim().split(/\r?\n/),imageQuestion) : undefined,[body,index,writing,imageQuestion]);
}

function ReadingLink({card,body}:{card:AnswerCard;body:string}) {
  const zh=/[\u3400-\u9fff]/.test(body) && !/[ぁ-ヿ]/.test(body);
  const isNode=card.kind==="passives";
  const isGem=card.kind==="skill-gems" || card.kind==="support-gems";
  const frame=card.frame;
  const label=zh ? (isNode?"在天赋树中查看 ":isGem?"宝石标签和效果请参考 ":"详情请参考 ") :
    isNode ? "View " : "See ";
  const suffix=zh ? (isNode?" 的位置":"") :
    isNode ? " on the passive tree" : isGem ? " for gem tags and effects" : " for details";
  return <p className={s.readingLink}>
    <a href={cardHref(card)}>
      <span aria-hidden><i style={{backgroundImage:"url("+card.src+")",
        ...(frame ? {width:frame.w,height:frame.h,backgroundPosition:"-"+frame.x+"px -"+frame.y+"px",
          transform:"scale("+24/Math.max(frame.w,frame.h)+")"} : {width:24,height:24,backgroundSize:"contain"})}}/></span>
      <span>{label}<strong>{card.name}</strong>{suffix}</span>
    </a>
  </p>;
}

function ReplyText({ text, sources=[], writing=false,expected,imageQuestion }: {imageQuestion?:string;expected?:number; text: string; sources?:WebSource[]; writing?:boolean }) {
  const view=citationView(text,sources);
  const lines = view.body.trim().split(/\r?\n/);
  const cards=useAnswerCards(view.body,writing,imageQuestion);
  const blocks = [];

  const links = view.entries.map(e=>e.ref);

  const domains = new Set(links.flatMap(link => link ? [link.host] : [])).size;
  const linked = new Set<string>();
  const options=[...(cards?.values()??[])].flat();
  const primary=options.find(c=>c.kind==="passives")??options.find(c=>c.kind!=="modifiers" && c.kind!=="screen")??options.find(c=>c.kind==="screen");
  const details=primary &&
    !/[ぁ-ヿ가-힣а-я]/i.test(view.body) &&
    (/[\u3400-\u9fff]/.test(view.body)||/\b(?:the|you|your|this|with|for|is)\b/i.test(view.body)) ? primary : undefined;
  const mentions = options.filter(card=>card!==details && card.kind!=="screen").slice(0,2)
    .flatMap(card=>[card.name,...(card.aliases??[])].map(label=>({label,card})))
    .sort((a,b)=>b.label.length-a.label.length);
  const matcher = mentions.length ? new RegExp(mentions.map(({label})=>{
    const literal=label.replace(/[.*+?^$()|[\]\\]/g,"\\$&").replaceAll("'","['’]");
    return /^[a-z0-9]/i.test(label) ? "\\b"+literal+"\\b" : literal;
  }).join("|"),"gi") : undefined;
  function linkText(value:string){
    if(!matcher)return value;
    const parts=[];
    let start=0;
    for(const hit of value.matchAll(matcher)){
      const label=hit[0].replaceAll("’","'");
      const found=mentions.find(m=>m.label===label ||
        ((m.card.kind==="modifiers" || m.label.includes(" ")) && m.label.toLowerCase()===label.toLowerCase()));
      if(!found)continue;
      const href=cardHref(found.card);
      if(linked.has(href))continue;
      linked.add(href);
      parts.push(value.slice(start,hit.index),<a key={href} href={href}
        className={s.answerTerm} title={cardKinds[found.card.kind]+" · "+found.card.name}>{hit[0]}</a>);
      start=hit.index+hit[0].length;
    }
    return start ? [...parts,value.slice(start)] : value;
  }
  function references(value:string){
    if(!sources.length)return linkText(value);
    return value.split(/(\[\d{1,3}\])/g).map((part,i)=>{
      if(i%2===0)return linkText(part);
      const n=Number(part.slice(1,-1));
      const ref=links[n-1];
      if(!ref)return null;

      return <sup key={i} className={s.citation} title={view.entries[n-1].source.title}>[{n}]</sup>;
    });
  }
  const inline = (value: string) =>
    value
      .split(/(\*\*[^*]+\*\*)/g)
      .map((part, i) =>
        i % 2 ? <strong key={i}>{references(part.slice(2, -2))}</strong> : references(part),
      );
  for (let i = 0; i < lines.length; i++) {

    const line = lines[i].trim();
    if (!line) continue;
    if (/^\d+[.)]\s/.test(line)) {
      const steps=[];
      const start=parseInt(line,10);
      while(i<lines.length && /^\d+[.)]\s/.test(lines[i].trim())){
        steps.push(<li key={i}>{inline(lines[i].trim().replace(/^\d+[.)]\s+/,""))}</li>);
        i++;
        while(i<lines.length && !lines[i].trim())i++;
      }
      i--;
      blocks.push(<ol key={i} start={start}>{steps}</ol>);
    } else if (/^[-*•]\s/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s/.test(lines[i].trim())) {
        items.push(<li key={i}>{inline(lines[i].trim().slice(2))}</li>);
        i++;
      }
      i--;
      blocks.push(<ul key={i}>{items}</ul>);
    } else if (/^#{1,6}\s/.test(line)) {
      blocks.push(
        <p key={i} role="heading" aria-level={3}>
          <strong>{inline(line.replace(/^#+\s+/, ""))}</strong>
        </p>,
      );
    } else {
      blocks.push(<p key={i}>{inline(line)}</p>);
    }
  }
  if(details)
    blocks.push(<ReadingLink key="details" card={details} body={view.body}/>);
  return <div className={s.reply} data-writing={writing||undefined} aria-busy={writing}>
    {blocks}
    {!writing && (view.unavailable>0 || (expected!=null && expected!==view.cited)) && <small>Some references are unavailable. Refresh the page to load the latest source list.</small>}
    {!writing && view.cited>0 && <details className={s.researchLinks}>
      <summary>Web sources · {links.filter(Boolean).length} from {domains} {domains === 1 ? "site" : "sites"} · {view.cited} cited</summary>
      {links.slice(0,view.cited).map((ref,i)=>ref && <p key={i}>[{i+1}] {view.entries[i].source.title} · {ref.tier}</p>)}
    </details>}
  </div>;
}

function RelatedQuestions({
  question,
  answer,
  history,
  patch,
  saved,
  disabled,
  onLoaded,
  onSelect,
}: {
  question: string;
  answer: string;
  history: Msg[];
  patch?: string;
  saved?: string[];
  disabled: boolean;
  onLoaded: (questions: string[]) => void;
  onSelect: (question: string) => void;
}) {
  const [attempt, retry] = useState(0);
  const [failedAttempt, fail] = useState<number>();
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const save = useEffectEvent(onLoaded);
  const questions = saved?.filter(
    (text) =>
      text !== "What should I check next?" &&
      text !== "Check my other gear" && Boolean(text.trim()),
  );
  const loaded = saved?.length === 0 || Boolean(questions?.length);
  const label = "Related questions";
  const body = JSON.stringify({
    history: recentContext(
      history.filter((message) => message.content.trim() && !message.failure),
      2,
      { user: 450, assistant: 650 },
    ),
    question: compactText(question, 1000),
    answer: compactText(answer, 2200),
    patch,
  });

  useEffect(() => {
    if (loaded) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/related", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body,
        });
        if (response.status === 401) {
          if (!controller.signal.aborted) setRequiresSignIn(true);
          return;
        }
        if (!response.ok) throw Error("Related questions unavailable.");
        const result = await response.json();
        if (
          !Array.isArray(result.questions) ||
          !result.questions.every(
            (item: unknown) =>
              typeof item === "string" && Boolean(item.trim()),
          )
        )
          throw Error("Invalid related questions.");
        if (!controller.signal.aborted) save(result.questions);
      } catch {
        if (!controller.signal.aborted) fail(attempt);
      }
    })();
    return () => controller.abort();
  }, [body, loaded, attempt]);

  if ((loaded && !questions?.length) || requiresSignIn) return null;
  return (
    <div className={s.relatedQuestions} role="group" aria-label={label}>
      <small>{label}</small>
      {loaded ? (
        questions?.slice(0, 3).map((text) => (
          <button
            key={text}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(text)}
          >
            {text}
          </button>
        ))
      ) : failedAttempt === attempt ? (
        <button type="button" onClick={() => retry(attempt + 1)}>
          Retry related questions
        </button>
      ) : (
        <small role="status">Generating related questions…</small>
      )}
    </div>
  );
}
export function Table({
  rows,
  template = false,
  preview = false,
}: {
  rows: ReturnType<typeof compareItems>;
  template?: boolean;
  preview?: boolean;
}) {
  return (
    <div className={s.scroll}>
      <table>
        <thead>
          <tr>
            <th>Stat</th>
            <th>{preview ? "Ruby Ring" : "A"}</th>
            <th>{preview ? "Topaz Ring" : "B"}</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.stat}>
              <td>{playerError(englishStatName(r.stat), "Unknown stat")}</td>
              <td>{r.a ?? "?"}</td>
              <td>{r.b ?? "?"}</td>
              <td>
                {r.delta === null
                  ? "Unknown"
                  : (r.delta > 0 ? "+" : "") + r.delta + " " + r.unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        {preview ? "Example · " : ""}
        {template ? "Template fields" : "Player values"} · pp = percentage
        points
      </small>
    </div>
  );
}
export function AssistantLink() {
  return (
    <a
      className={s.primary}
      href="#assistant"
      onClick={() =>
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLTextAreaElement>(
              "#assistant textarea[data-composer]",
            )
            ?.focus({ preventScroll: true }),
        )
      }
    >
      ✦ Ask AI
    </a>
  );
}

// An entry can hydrate before the shared drawer in a separate Suspense boundary.
let pendingAsk: RequestContext | undefined;
export function requestAssistant(detail: RequestContext) {
  const event = new CustomEvent("exile:ask", { detail, cancelable: true });
  if (window.dispatchEvent(event)) pendingAsk = detail;
}
export function Ask({
  context = [],
  starters,
  question = "",
  stage,
  patch,
  label = "Ask AI",
}: {
  settings: Settings;
  context?: Context[];
  starters?: Starters;
  question?: string;
  stage?: string;
  patch?: string;
  label?: string;
}) {
  const topic: RequestContext = {
    context,
    starters,
    stage,
    patch,
    draft:
      question ||
      starters?.questions[0] ||
      (context.length
        ? "What should I know about " +
          context.map((x) => x.name).join(" and ") +
          "?"
        : ""),
  };
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className={s.primary}
      data-ai-topic={JSON.stringify(topic)}
      onClick={() => requestAssistant(topic)}
    >
      ✦　{label}
    </button>
  );
}

type RequestContext = Pick<Session, "context" | "draft" | "stage" | "patch"> & {
  resume?: boolean;
  reopen?: boolean;
  starters?: Starters;
};
type ChatProps = {
  standalone?: boolean;
  settings: Pick<Settings, "snapshot" | "vision" | "ai">;
  floating?: boolean;
};
type Activity = "Thinking…" | "Reading image…" | "Reply ready" | "Check chat" | "";

function Thinking({ stage }: { stage: string }) {
  const [seconds, tick] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => tick(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const label = stage === "Analyzing screenshot…" ? "Analyzing screenshot"
    : stage === "Checking response…" ? "Checking response"
    : stage === "Checking current Path of Exile 2 sources…" ? "Searching the web"
    : stage === "Checking web sources…" ? "Reviewing search results"
    : stage === "Checking PoE 2 Wiki…" ? "Checking PoE 2 Wiki"
    : stage === "Cross-checking web results with game data…" ? "Checking web results"
    : stage === "Generating answer…" || stage === "Retrying answer…" ? "Preparing your answer"
    : "Thinking";
  return (
    <div className={s.thinking}>
      <span role="status" aria-live="polite">{label}</span>
      <span className={s.sparks} aria-hidden="true"><i /><i /><i /></span>
      <small aria-hidden="true">{seconds}s</small>
      {seconds >= 12 && <small>Still working. You can keep browsing this page.</small>}
    </div>
  );
}
const chatAuth = createAuthClient();

export function FloatingChat({ settings }: ChatProps) {
  const path = usePathname();
  if (path === "/" || path === "/agent" || path === "/admin" || path.startsWith("/admin/"))
    return null;
  return <Chat settings={settings} floating />;
}

export function Chat({ settings, floating, standalone }: ChatProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [request, setRequest] = useState<RequestContext | null | undefined>();
  const [activity, report] = useState<Activity>("");
  const [interactive, setInteractive] = useState(false);
  const [overComposer, setOverComposer] = useState(false);
  useEffect(()=>{
    if (standalone || floating || !interactive) return;
    const check = () => {
      const rect = document.getElementById("assistant")?.getBoundingClientRect();
      setOverComposer(!!rect && rect.bottom>innerHeight-85 && rect.top<innerHeight);
    };
    check();
    window.addEventListener("scroll",check,{passive:true});
    window.addEventListener("resize",check);
    return ()=>{
      window.removeEventListener("scroll",check);
      window.removeEventListener("resize",check);
    };
  },[standalone,floating,interactive]);
  const [panel, mount] = useState<HTMLDialogElement | null>(null);
  function open(page: RequestContext | null) {
    const element = dialog.current;
    if (!element) return;
    report(old => old === "Reply ready" || old === "Check chat" ? "" : old);
    setRequest(page);
    mount(element);
    if (!element.open) element.showModal();
  }
  function openPage() {
    if (!floating || activity) return open(null);
    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button[data-ai-topic]"),
    );
    const button =
      buttons.find((b) => {
        const rect = b.getBoundingClientRect();
        return rect.height && rect.top >= 0 && rect.top < innerHeight;
      }) ?? buttons[0];
    const topic: RequestContext | undefined = button?.dataset.aiTopic
      ? JSON.parse(button.dataset.aiTopic)
      : undefined;
    const starters = pageQuestions(location.pathname);
    const mode = { resume: true, reopen: !!panel };
    open(
      topic
        ? { ...topic, ...mode }
        : starters
          ? { context: [], starters, draft: starters.questions[0], ...mode }
          : null,
    );
  }
  useLayoutEffect(() => {
    const ask = (event: Event) => {
      event.preventDefault();
      pendingAsk = undefined;
      open((event as CustomEvent<RequestContext>).detail);
    };
    if (pendingAsk)
      queueMicrotask(() => {
        if (dialog.current && pendingAsk) requestAssistant(pendingAsk);
      });
    window.addEventListener("exile:ask", ask);
    // The root layout may hydrate before the streamed page. Wait for its
    // visible heading so the launcher can read the right topic on first click.
    const observer = new MutationObserver(ready);
    function ready() {
      if (!document.querySelector("main h1")?.getClientRects().length) return;
      observer.disconnect();
      setInteractive(true);
    }
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "style"],
    });
    const fallback = window.setTimeout(() => {
      observer.disconnect();
      setInteractive(true);
    }, 5000);
    queueMicrotask(ready);
    return () => {
      clearTimeout(fallback);
      observer.disconnect();
      window.removeEventListener("exile:ask", ask);
    };
  }, []);
  const fromHeader = useEffectEvent((e: MouseEvent) => {
    if (
      floating &&
      e.target instanceof Element &&
      e.target.closest("[data-open-assistant]") &&
      !e.defaultPrevented &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.shiftKey &&
      e.button === 0
    ) {
      e.preventDefault();
      openPage();
    }
  });
  useLayoutEffect(() => {
    const click = (event: MouseEvent) => fromHeader(event);
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, []);
  return (
    <>
      {!standalone && <button
        type="button"
        aria-haspopup="dialog"
        aria-label={activity ? "Open AI Assistant · " + activity : "Open AI Assistant"}
        data-activity={activity ? (activity.endsWith("…") ? "working" : "ready") : undefined}
        className={s.launcher}
        data-overlap={overComposer || undefined}
        disabled={!interactive}
        onClick={openPage}
      >
        <Eye size={23} />
        <span>{activity || "AI Assistant"}</span>
      </button>}
      <dialog
        className={s.dialog}
        ref={dialog}
        aria-label="AI Assistant"
        onClose={(e) => {
          if (!e.currentTarget.open) {
            setRequest(undefined);
            if (!floating) mount(null);
          }
        }}
      />
      {!floating && panel && <div aria-hidden className={s.chat} />}
      {(!floating || panel) && (
        <ChatSession
          standalone={standalone}
          settings={settings}
          report={report}
          floating={floating}
          panel={panel}
          request={request}
        />
      )}
    </>
  );
}

type WorkspaceProps = ChatProps & {
  report: (activity: Activity) => void;
  panel: HTMLDialogElement | null;
  request?: RequestContext | null;
};
function ChatSession(props: WorkspaceProps) {
  const { data: session, isPending } = chatAuth.useSession();
  const owner = session?.user.id;
  if (isPending && !owner) {
    const loading = (
      <div className={s.waiting} role="status">
        <Eye />
        Opening the AI assistant…
      </div>
    );
    return props.panel ? (
      createPortal(loading, props.panel)
    ) : (
      <section id="assistant" className={s.chat}>
        {loading}
      </section>
    );
  }
  return <ChatWorkspace key={owner || "guest"} {...props} owner={owner} />;
}

function ChatWorkspace({
  standalone,
  settings,
  report,
  panel,
  request,
  floating,
  owner,
}: WorkspaceProps & { owner?: string }) {
  const storageKey = owner ? "exile.chats.v2:" + owner : "exile.chats.guest";
  const transferKey = "exile.open:" + storageKey;
  const minimized = () => floating && !panel?.open;
  const close = panel ? () => panel.close() : undefined;
  const [all, set] = useState<Session[]>([fresh(true)]),
    [index, select] = useState(0),
    [ready, init] = useState(false),
    [full, expand] = useState(false),
    [sidebar, show] = useState(false),
    [preview, view] = useState(false),
    [busy, status] = useState(""),
    [error, warn] = useState(""),
    [file, attach] = useState<File>(),
    [url, image] = useState(""),
    [limit, setLimit] = useState<AccessPrompt>(),
    [confirmClear, setConfirmClear] = useState(false),
    [jump, offer] = useState(false);
  const [newReply, trackReply] = useState<Msg>();
  const [reveal,setReveal]=useState<{reply:Msg;end:number}>();
  const animating=!!reveal && reveal.reply===newReply && !preview && all[index]?.messages.at(-1)===reveal.reply;
  const activeReveal=animating?reveal?.reply:undefined;
  useEffect(()=>{
    if(reveal && !animating)queueMicrotask(()=>setReveal(current=>current===reveal?undefined:current));
  },[reveal,animating]);
  useEffect(()=>{
    if(!activeReveal)return;
    const stops=revealStops(activeReveal.content);
    const start=performance.now();
    const finish=()=>setReveal(current=>current?.reply===activeReveal?undefined:current);
    const timer=window.setInterval(()=>{
      const end=revealEnd(stops,performance.now()-start);
      if(!end || document.hidden){
        clearInterval(timer);
        finish();
      }else setReveal(current=>current?.reply===activeReveal && current.end<end?{reply:activeReveal,end}:current);
    },42);
    document.addEventListener("visibilitychange",finish);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",finish);};
  },[activeReveal]);
  const photoPreview = useRef<HTMLDialogElement>(null);
  const limitDialog = useRef<HTMLDialogElement>(null);
  const limitTitle = useId();
  const input = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null),
    abort = useRef<AbortController | null>(null),
    fullButton = useRef<HTMLButtonElement>(null);
  const current = all[index],
    { messages, draft, context } = current;
  const keep = (x: Session) =>
    Boolean(
      x.messages.length ||
      (x.draft.trim() && !x.prefilled),
    );
  const today = ready ? new Date() : new Date(0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate()-1);
  const history = all.map((chat,i)=>{
    const last = chat.messages.findLast(m=>m.answeredAt)?.answeredAt;
    const time = last ? Date.parse(last) : 0;
    const date = new Date(time).toDateString();
    const group = !time ? "Recent chats" : date===today.toDateString() ? "Today" :
      date===yesterday.toDateString() ? "Yesterday" : "Earlier";
    return {chat,i,time,group};
  }).filter(item=>keep(item.chat)).sort((a,b)=>(b.time || Infinity)-(a.time || Infinity));
  const pagePrompts = current.starters;
  const initial = pagePrompts || context.length > 0;

  const update = (data: Partial<Session>) =>
    set((old) =>
      old.map((x, i) =>
        i === index
          ? {
              ...x,
              ...data,
              ...("draft" in data
                ? { prefilled: data.prefilled ?? false }
                : {}),
            }
          : x,
      ),
    );
  function showAccessPrompt(result: { code?: string; resetsAt?: string }) {
    const loginRequired = result.code === "LOGIN_REQUIRED";
    if (!loginRequired && result.code !== "TRIAL_LIMIT") return false;
    setLimit({
      loginRequired,
      resetsAt: result.resetsAt,
    });
    return true;
  }
  useEffect(() => {
    const dialog = limitDialog.current;
    if (limit && dialog && !dialog.open && (!panel || panel.open)) dialog.showModal();
  }, [limit, panel, request]);
  const working = Boolean(busy);
  // A hidden drawer stays mounted. Only leaving the document interrupts generation.
  useEffect(() => {
    if (!working) return;
    function beforeLeave(event: BeforeUnloadEvent) {
      if (!abort.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    const interrupt = () => abort.current?.abort("interrupted");
    const disconnect = () => abort.current?.abort("offline");
    window.addEventListener("beforeunload", beforeLeave);
    window.addEventListener("pagehide", interrupt);
    window.addEventListener("offline", disconnect);
    return () => {
      window.removeEventListener("beforeunload", beforeLeave);
      window.removeEventListener("pagehide", interrupt);
      window.removeEventListener("offline", disconnect);
    };
  }, [working]);
  useEffect(() => () => report(""), [report]);
  const lastStored = useRef<string | null>(null);
  const restore = useEffectEvent((first: boolean) => {
    if (!first && (busy || file)) return;
    let saved: Session[] = [];
    let selected = 0;
    try {
      const storage = owner ? localStorage : sessionStorage;
      const raw = storage.getItem(storageKey);
      if (!first && raw === lastStored.current) return;
      lastStored.current = raw;
      const state = JSON.parse(raw || "null");
      if (Array.isArray(state?.chats)) {
        saved = state.chats
          .filter(
            (x: Session) =>
              x &&
              Array.isArray(x.messages) &&
              typeof x.draft === "string" &&
              Array.isArray(x.context),
          )
          .map((chat: Session & { character?: string; league?: string }) => {
            chat.sessionId ||= sessionId();
            delete chat.character;
            delete chat.league;
            return chat;
          });
        if (
          Number.isInteger(state.index) &&
          state.index >= 0 &&
          state.index < saved.length
        )
          selected = state.index;
        if (state.index === -1) saved.unshift(fresh());
      }
      if (first && !floating && (standalone || location.hash === "#assistant")) {
        const raw = sessionStorage.getItem(transferKey);
        if (raw) {
          sessionStorage.removeItem(transferKey);
          saved.unshift({...JSON.parse(raw),sessionId:sessionId()});
          selected = 0;
        }
      }
    } catch {}
    if (!saved.length) saved.push(fresh());
    set(saved);
    select(selected);
    if (!first) {
      view(false);
      offer(false);
      warn("");
    }
    init(true);
  });
  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => { if (!disposed) restore(true); });
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) restore(false);
    };
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) restore(false);
    };
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", resume);
    const focusAssistant = () => {
      if (location.hash === "#assistant")
        input.current?.focus({ preventScroll: true });
    };
    if (!floating) {
      focusAssistant();
      window.addEventListener("hashchange", focusAssistant);
    }
    return () => {
      disposed = true;
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("hashchange", focusAssistant);
      abort.current?.abort();
    };
  }, [owner, floating, storageKey, transferKey]);

  const applyRequest = useEffectEvent((page: RequestContext) => {
    if (busy || file) return;
    // A general launcher reopens the active conversation. A specific question
    // must never inherit another topic's messages, edited draft or equipment.
    if (page.reopen && (current.prefilled || keep(current))) return;
    if (
      page.resume &&
      (current.messages.length ||
        (!current.starters && !context.length && keep(current)))
    )
      return;
    const sameTopic =
      current.stage === page.stage &&
      (current.patch ?? null) === (page.patch ?? null) &&
      current.context.length === page.context.length &&
      current.context.every((c, i) => c.id === page.context[i].id) &&
      (page.context.length > 0 ||
        (current.starters?.title === page.starters?.title &&
          current.draft === page.draft));
    if (page.resume && sameTopic) return;
    const edited = !!draft.trim() && !current.prefilled;
    const next = {
      context: page.context,
      stage: page.stage,
      patch: page.patch,
      starters: page.starters,
      draft: page.draft,
      prefilled: true,
    };
    if (
      keep(current) &&
      (!sameTopic ||
        edited ||
        (current.snapshot && current.snapshot !== settings.snapshot))
    ) {
      if (sameTopic && draft === page.draft) return;
      set([{ ...fresh(), ...next }, ...all.filter(keep)]);
      select(0);
    } else update(next);
    clear();
  });
  useLayoutEffect(() => {
    if (!ready) return;
    if (request)
      queueMicrotask(() => {
        if (panel?.open) applyRequest(request);
      });
    if (panel?.open) input.current?.focus({ preventScroll: true });
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [ready, request, panel]);
  useLayoutEffect(() => {
    if (ready)
      try {
        const storage = owner ? localStorage : sessionStorage;
        let chats = all.filter(keep);
        const latest=storage.getItem(storageKey);
        if (latest!==lastStored.current) {
          if (busy || file) return;
          const previous:Session[]=JSON.parse(lastStored.current||"null")?.chats??[];
          const other:Session[]=JSON.parse(latest||"null")?.chats??[];
          if(!Array.isArray(other) || !other.every(c=>c?.sessionId && Array.isArray(c.messages) && typeof c.draft==="string" && Array.isArray(c.context))) return;
          chats=mergeChats(previous,chats,other,sessionId);
          const active=all[index];
          const next=keep(active)?chats:[active,...chats];
          const selected=next.findIndex(c=>c.sessionId===active.sessionId);
          const merged=chats.length?JSON.stringify({chats,index:keep(active)?Math.max(0,selected):-1}):null;
          if (merged!==latest) {
            if(merged===null) storage.removeItem(storageKey);
            else storage.setItem(storageKey,merged);
          }
          lastStored.current=merged;
          queueMicrotask(()=>{
            set(next.length?next:[fresh()]);
            select(Math.max(0,selected));
          });
          return;
        }
        const value = chats.length
          ? JSON.stringify({ chats, index: chats.indexOf(all[index]) })
          : null;
        if (value === lastStored.current) return;
        if (value === null) storage.removeItem(storageKey);
        else storage.setItem(storageKey, value);
        lastStored.current = value;
      } catch {
        queueMicrotask(() =>
          warn("Browser storage is full. Changes may not persist."),
        );
      }
  }, [ready, all, index, storageKey, owner, busy, file]);
  useEffect(() => {
    if (!jump && log.current) log.current.scrollTop = messages.length || preview ? log.current.scrollHeight : 0;
  }, [messages, jump, preview, panel, reveal]);
  const labels=useRef<{file:File;ids:Promise<{state:string;ids:string[]}>}|null>(null);
  useEffect(() => {
    if (!file) return;
    const controller=new AbortController();
    labels.current={file,ids:import("./image-labels").then(m=>m.identify(file,controller.signal)).catch(()=>({state:"loading",ids:[]}))};
    const u = URL.createObjectURL(file);
    queueMicrotask(() => image(u));
    return () => {controller.abort();labels.current=null;URL.revokeObjectURL(u);};
  }, [file]);
  function clear() {
    warn("");
    view(false);
    show(false);
    attach(undefined);
    offer(false);
  }
  async function readImage() {
    if (!file || busy || abort.current) return;
    report("Reading image…");
    const ctl = new AbortController();
    abort.current = ctl;
    status("Reading image…");
    const timeout = window.setTimeout(() => ctl.abort("timeout"), 65000);
    try {
      const form = new FormData();
      form.append("image", file, "screenshot");
      const r = await fetch("/api/vision", {
          method: "POST",
          body: form,
          signal: ctl.signal,
        }),
        v = await r.json();
      ctl.signal.throwIfAborted();
      if (showAccessPrompt(v)) return;
      if (!v.text) throw Error(v.error || "No readable fields.");
      const nextDraft = [draft, v.text].filter(Boolean).join("\n\n");
      if (nextDraft.length > 6000) {
        warn("The extracted stats won’t fit. Shorten your draft and read the image again.");
        return;
      }
      update({ draft: nextDraft, prefilled: false });
      attach(undefined);
      warn(v.partial ? "Some stats were unreadable. Check the details before sending." : "Check the extracted stats before sending.");
      requestAnimationFrame(() => input.current?.focus());
    } catch (e) {
      warn(
        ctl.signal.aborted ? "Image reading interrupted. Try again when ready." : playerError(
          (e as Error).message,
          "Could not read the image. Please try again.",
        ),
      );
    } finally {
      window.clearTimeout(timeout);
      report(minimized() ? "Check chat" : "");
      abort.current = null;
      status("");
    }
  }
  async function send(selectedText?: string, items?: [Values, Values]) {
    if (busy || abort.current || (file && (selectedText || items))) return;
    const changedSnapshot =
      current.snapshot && current.snapshot !== settings.snapshot;
    const text = selectedText || draft.trim() || (file ? "Analyze this screenshot" : "");
    const preserveDraft = Boolean(
      items || (selectedText && draft.trim() && draft.trim() !== selectedText),
    );
    if (!text) return;
    const ctl = new AbortController();
    abort.current = ctl;
    view(false);
    warn("");
    status("Thinking…");
    report("Thinking…");
    const timeout = window.setTimeout(() => ctl.abort("timeout"), 80000);
    offer(false);
    const previous = messages.at(-1);
    const question = messages.at(-2);
    const askAgain = !file && !question?.screenshot && question?.role === "user" && question.content === text && !items;
    // Keep the context preceding the first attempt, even after several retries.
    let historyEnd = messages.length;
    while (askAgain && historyEnd >= 2 &&
      messages[historyEnd - 1].role === "assistant" &&
      messages[historyEnd - 2].role === "user" &&
      !messages[historyEnd - 2].items && messages[historyEnd - 2].content === text) {
      historyEnd -= 2;
    }
    const retrying =
      previous?.role === "assistant" &&
      (previous.failure ||
        previous.degraded ||
        !previous.content.trim()) &&
      question?.role === "user" &&
      question.content === text && Boolean(question.screenshot) === Boolean(file);
    const next: Msg[] = [
      ...(retrying ? messages.slice(0, -2) : messages),
      { role: "user", content: text, items, screenshot: !!file },
    ];
    const patch =
      conversationPatch(
        [{ role: "user", content: text }],
        "patch" in current
          ? (current.patch ?? undefined)
          : conversationPatch(messages),
      ) ?? null;
    const activeContext = changedSnapshot ? [] : context;
    const attempt = process.env.NODE_ENV==="development" && globalThis.crypto?.randomUUID?.().slice(0,8) || undefined;
    const answer: Msg = { role: "assistant", content: "", pending: true, attempt };
    const paint = () => {
      const reply = { ...answer };
      trackReply(reply);
      const animate=!reply.pending && !reply.failure && !reply.degraded && reply.content.length>65 &&
        !minimized() && !document.hidden && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      setReveal(animate?{reply,end:revealStops(reply.content)[0]??reply.content.length}:undefined);
      // An earlier reply can be rated while the next answer is streaming.
      set(old=>old.map(chat=>chat.sessionId !== current.sessionId ? chat : {
        ...chat,
        snapshot: settings.snapshot,
        patch,
        context: activeContext,
        stage: changedSnapshot ? undefined : current.stage,
        messages: [...next.map((msg,j)=>msg.receipt && chat.messages[j]?.receipt===msg.receipt
          ? chat.messages[j] : msg), reply],
      }));
    };
    paint();
    if (!preserveDraft) update({ draft: "" });
    try {
      const ocr=file && labels.current?.file===file
        ? await Promise.race([labels.current.ids,new Promise<{state:string;ids:string[]}>(resolve=>setTimeout(()=>resolve({state:"wait_limit",ids:[]}),7000))])
        : undefined;
      ctl.signal.throwIfAborted();
      const payload = JSON.stringify({
          imageIds:ocr?.ids,ocrState:ocr?.state,
          messages: [
            ...recentContext(
              (askAgain ? messages.slice(0, historyEnd) : next.slice(0, -1))
                .filter((x) => x.content.trim() && !x.failure),
              2,
              { user: 700, assistant: 1200 },
            ),
            { role: "user", content: compactText(text, 6000) },
          ],
          context: activeContext.map((c) => c.id),
          askAgain,
          snapshot: settings.snapshot,
          patch,
          stage: changedSnapshot ? undefined : current.stage,
          items,
        });
      const form = file ? new FormData() : null;
      if (file && form) {
        status("Analyzing screenshot…");
        form.set("image", file, "screenshot");
        form.set("payload", payload);
      }
      const headers = new Headers();
      if (!form) headers.set("Content-Type", "application/json");
      if (attempt) headers.set("X-Chat-Attempt", attempt);
      const r = await fetch("/api/chat", {
        method: "POST",
        cache: "no-store",
        signal: ctl.signal,
        headers,
        body: form ?? payload,
      });
      ctl.signal.throwIfAborted();
      if (!r.ok) {
        const v = await r.json();
        ctl.signal.throwIfAborted();
        if (showAccessPrompt(v)) {
          update({ ...current, draft: preserveDraft || file ? current.draft : text });
          return;
        }
        answer.rows = v.rows;
        throw Error(v.error || "The chat request failed. Please retry.");
      }
      let buf = "";
      let completed = false;
      for await (const chunk of r.body!.pipeThrough(new TextDecoderStream())) {
        ctl.signal.throwIfAborted();
        const lines = (buf + chunk).split("\n");
        buf = lines.pop()!;
        for (const line of lines) {
          const { type, data } = JSON.parse(line);
          if (type === "status" && typeof data === "string") status(data);
          if (type === "research") answer.research = data;
          if (type === "follow" && Array.isArray(data)) {
            answer.follow = data;
            answer.followWithHistory = true;
          }
          if (type === "receipt" && typeof data==="string") answer.receipt=data;
          if (type === "answer") {
            status("Writing…");
            answer.content += data;
          }
          if (type === "comparison") {
            answer.rows = data;
            paint();
          }
          if (type === "error") throw Error(data);
          if (type === "done") completed = true;
          if (type === "degraded") answer.degraded = true;
        }
      }
      ctl.signal.throwIfAborted();
      if (!completed || !answer.content.trim())
        throw Error("No complete answer was received. Please retry.");
      delete answer.pending;
      answer.answeredAt = new Date().toISOString();
      if (file && !answer.degraded) attach(undefined);
      paint();
    } catch (e) {
      delete answer.pending;
      answer.content = "";
      answer.failure = ctl.signal.aborted
        ? ctl.signal.reason === "timeout" ? "The reply took too long. Try again."
          : ctl.signal.reason === "offline" ? "Connection lost. Reconnect and retry your question."
          : ctl.signal.reason === "interrupted" ? "Reply interrupted. Retry when ready."
          : "Stopped. Your question is saved."
        : playerError(
            (e as Error).message,
            "Could not complete the request. Please try again.",
          );
      paint();
      if (!preserveDraft) update({ draft: file ? draft : text });
    } finally {
      window.clearTimeout(timeout);
      report(minimized() ? (answer.content ? "Reply ready" : "Check chat") : "");
      abort.current = null;
      status("");
    }
  }
  function pick(f?: File) {
    if (!f || busy || abort.current) return;
    if (
      !settings.vision ||
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      !f.size || f.size > 4 * 1024 * 1024
    )
      return warn("Choose one PNG, JPEG or WebP up to 4 MB.");
    warn("");
    view(false);
    image("");
    attach(f);
  }
  const workspace = (
    <section
      id="assistant"
      className={[
        s.chat,
        full && !panel ? s.full : "",
        close ? s.embedded : "",
      ].join(" ")}
      onKeyDown={(e) => {
        if (
          e.key === "Escape" &&
          !photoPreview.current?.open &&
          !limitDialog.current?.open &&
          (full || sidebar)
        ) {
          e.preventDefault();
          expand(false);
          show(false);
          fullButton.current?.focus();
        }
      }}
    >
      <dialog
        ref={limitDialog}
        className={s.trialDialog}
        aria-labelledby={limitTitle}
        onClose={() => setLimit(undefined)}
      >
        {limit && (
          <>
            <div className={s.trialIcon} aria-hidden="true">
              <Eye size={22} />
            </div>
            <h2 id={limitTitle}>
              {limit.loginRequired
                ? "Sign in to use the AI assistant"
                : "Daily free allowance used"}
            </h2>
            <p>
              {limit.loginRequired
                ? `Sign in to ask up to ${dailyLimit} free questions each day.`
                : `You’ve used your ${dailyLimit} free questions today. AI Assistant Monthly offers unlimited questions for ${monthlyPlan.label}.`}
            </p>
            {limit.resetsAt && (
              <p className={s.trialReset}>
                Free questions reset{" "}
                <time dateTime={limit.resetsAt}>
                  {new Date(limit.resetsAt).toLocaleString("en-US", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </p>
            )}
            <div className={s.trialActions}>
              <button
                type="button"
                onClick={() => limitDialog.current?.close()}
              >
                Maybe later
              </button>
              <a
                className={s.primary}
                href={limit.loginRequired ? "/account" : "/pricing"}
              >
                {limit.loginRequired ? "Sign in" : "View monthly plan"}
              </a>
            </div>
          </>
        )}
      </dialog>
      {sidebar && <button className={s.chatShade} aria-label="Close history" onClick={()=>show(false)}/>}
      <aside className={sidebar ? s.visible : ""}>
        <button
          disabled={!!busy}
          onClick={() => {
            const topic = request?.starters
              ? {
                  context: request.context,
                  stage: request.stage,
                  patch: request.patch,
                  starters: request.starters,
                }
              : {};
            set([{ ...fresh(), ...topic }, ...all.filter(keep)]);
            select(0);
            clear();
          }}
        >
          <Plus size={18} /> New chat
        </button>
        <div className={s.history}>
          {!history.length && <><h2>Recent chats</h2><small>Your chats will appear here.</small></>}
          {history.map(({chat:x, i, group}, row) => (
            <div key={x.sessionId || i}>
              {history[row-1]?.group!==group && <h2>{group}</h2>}
              <div className={s.thread}>
                  <button
                    disabled={!!busy}
                    aria-pressed={index === i}
                    onClick={() => {
                      select(i);
                      clear();
                    }}
                  >
                    <MessageSquare size={15} />
                    <span>{(
                      x.messages[0]?.content ||
                      x.draft ||
                      "New chat"
                    )}</span>
                  </button>
                  <button
                    aria-label="Delete"
                    title="Delete chat"
                    disabled={!!busy}
                    onClick={() => {
                      const remaining = all.filter((_, j) => i !== j);
                      if (!remaining.length) remaining.push(fresh());
                      set(remaining);
                      const nextIndex =
                        i < index
                          ? index - 1
                          : Math.min(index, remaining.length - 1);
                      select(nextIndex);
                      if (i !== index) return;
                      clear();
                    }}
                  >
                    <X size={14} />
                  </button>
              </div>
            </div>
          ))}
        </div>
        <small>Saved on this device</small>
        <button disabled={!!busy} onClick={() => setConfirmClear(true)}>
          <Trash2 size={15} /> Clear chats
        </button>
        <ConfirmDialog
          open={confirmClear}
          title="Delete all local chats?"
          action="Delete chats"
          onClose={() => setConfirmClear(false)}
          onConfirm={() => {
            set([fresh()]);
            select(0);
            clear();
          }}
        />
      </aside>
      <div className={s.room}>
        <div className={s.bar}>
          <button
            className={s.mobile}
            aria-label="Chats"
            aria-expanded={sidebar}
            onClick={() => show(!sidebar)}
          >
            <History />
          </button>
          <b role={standalone ? "heading" : undefined} aria-level={standalone ? 1 : undefined}><Eye aria-hidden /> AI Assistant</b>
          {!standalone && !close && !busy && <a href="/agent" className={s.openAgent}>Open workspace</a>}
          {close ? (
            <>
              {busy ? <small>Minimize to keep working on this page</small> : <a
                href="/agent"
                onClick={() => {
                  if (!keep(current) && current.prefilled) {
                    try {
                      sessionStorage.setItem(
                        transferKey,
                        JSON.stringify(current),
                      );
                    } catch {}
                  }
                  panel?.close();
                }}
              >
                Open workspace
              </a>}
              <button
                aria-label={busy ? "Minimize" : "Close"}
                title={busy ? "Minimize and keep working on this page" : "Close"}
                onClick={close}
              >
                {busy ? <Minus /> : <X />}
              </button>
            </>
          ) : (
            <button
              ref={fullButton}
              aria-label={full ? "Exit fullscreen" : "Expand"}
              onClick={() => expand(!full)}
            >
              {full ? <Minimize size={19}/> : <Expand size={19} />}
            </button>
          )}
        </div>
        <div
          className={s.messages}
          ref={log}
          onScroll={(e) => {
            const d = e.currentTarget;
            offer(d.scrollHeight - d.scrollTop - d.clientHeight > 65);
          }}
        >
          {!preview && !messages.length && (
            <div className={s.welcome}>
              <Eye size={38} />
              <h2>
                {pagePrompts?.title ??
                  (initial ? "Ask AI" : "What brings you to Wraeclast?")}
              </h2>
              <div>
                {(pagePrompts?.questions ?? (initial ? [] : homeQuestions)).map(
                  (t, i) => (
                    <button
                      key={t}
                      onClick={() => {
                        update({ draft: t });
                        input.current?.focus();
                      }}
                    >
                      {[BowArrow, Shield, Gem, ScrollText].map((Icon, n) =>
                        n === i ? <Icon key={n} size={17} aria-hidden /> : null,
                      )}{" "}
                      <span>{t}</span><ArrowUpRight size={16} aria-hidden />
                    </button>
                  ),
                )}
              </div>
              {!initial && (
                <button onClick={() => view(true)}>View example</button>
              )}
            </div>
          )}
          {preview && (
            <button onClick={() => view(false)}>Example · Close ×</button>
          )}
          {(preview ? example : messages).map((m, i) => {
            const writing=activeReveal===m;
            return m.role === "user" ? (
              <div key={i} className={s.playerLine}>
                <p className={s.bubble}>
                  {m.screenshot && <ImageIcon className={s.imageTag} size={17} role="img" aria-label="Screenshot attached" />}
                  {m.content}
                </p>
                <span className={s.playerAvatar} aria-hidden="true" />
              </div>
            ) : (
              <div key={i} className={s.answer}>
                <Eye />
                <div>
                  {!preview && m.pending && i === messages.length - 1 && busy && (
                    <Thinking stage={busy} />
                  )}
                  {process.env.NODE_ENV==="development" && m.attempt && (m.pending || m.failure || m.degraded) &&
                    <small>Request {m.attempt}</small>}
                  {m.content && <ReplyText imageQuestion={!preview && messages[i-1]?.screenshot ? messages[i-1].content : undefined} text={stripEvidenceTags(writing?m.content.slice(0,reveal?.end):m.content)} expected={m.research?.totalCited} sources={m.research?.sources} writing={writing} />}
                  {writing && <button className={s.showReply} onClick={()=>setReveal(undefined)}>Show full answer</button>}
                  {!writing && m.content && !m.degraded && m.research && (
                    <details className={s.lookupNotes}><summary>Search details</summary><small>
                      {m.research.outcome === "plugin_cooldown" ? "Search plugin paused · using available game data" : m.research.outcome === "combined" ? (m.research.included>0 ? `${m.research.included} ${m.research.included === 1 ? "source" : "sources"} available` :
                         m.research.returned ? "No eligible source links" : m.research.providerSearches ? "Web search returned no links" : "Web search not confirmed") :
                       m.research.outcome === "cached" ? `Recent web results · ${m.research.included} reused · ${m.research.hosts.join(", ")}` : m.research.outcome === "included"
                        ? `Web search · ${m.research.included} of ${m.research.returned} results sent to the assistant · ${m.research.hosts.join(", ")}`
                        : m.research.outcome === "no_public_sources" ? "No matching public sources found" :
                        m.research.outcome === "supplemental" ? "Checked public game sources" : m.research.outcome === "filtered" ? `Web search · 0 of ${m.research.returned} results passed the checks`
                        : m.research.outcome === "empty" ? "Web search · No sources returned"
                        : m.research.outcome === "timeout" ? "Web search timed out"
                        : "Web search unavailable"}
                      {m.research.outcome !== "combined" && m.research.outcome !== "included" && m.research.outcome !== "cached" && m.research.included>0 && ` · ${m.research.included} search results retained`}
                      {!!m.research.recent && ` · ${m.research.recent} recent search result(s) available (last 10 min)`}
                      {!!m.research.guides && ` · ${m.research.guides} build ${m.research.guides===1?"guide":"guides"}`}
                      {!!m.research.skills && ` · PoE2DB · ${m.research.skills} skill ${m.research.skills===1?"page":"pages"}`}
                      {!!m.research.community && ` · ${m.research.community} community ${m.research.community===1?"source":"sources"}`}
                      {!!m.research.wiki && ` · PoE 2 Wiki · ${m.research.wiki} additional ${m.research.wiki===1?"page":"pages"}`}
                      {process.env.NODE_ENV==="development" && !preview &&
                        (!m.attempt || m.attempt !== newReply?.attempt) && <span> · Previous answer</span>}
                      {m.answeredAt && <time dateTime={m.answeredAt}> · {new Date(m.answeredAt).toLocaleString("en-US")}</time>}
                      {process.env.NODE_ENV==="development" && m.research.trace && ` · Request ${m.research.trace}`}
                    </small></details>
                  )}
                  {process.env.NODE_ENV==="development" && !writing && m.research?.turnStats && (
                    <details className={s.researchLinks}>
                      <summary>Request details · {m.research.turnStats.modelCalls ?? "—"} model call(s) · {(m.research.turnStats.elapsedMs/1000).toFixed(2)} s</summary>
                      <div>Search · {m.research.turnStats.searchState} · {m.research.providerSearches ?? "—"} call(s)</div>
                      <div>Provider links · {m.research.outcome==="cached" ? "cached" : m.research.returned} returned · {m.research.providerAvailable ?? Math.max(0,m.research.included-(m.research.turnStats.archiveFound??0)-(m.research.turnStats.forumFound??0))} available · {m.research.turnStats.providerSourcesCited} cited</div>
                       {m.research.turnStats.forumFound != null && <div>Forum reader · {m.research.turnStats.forumFound} found · {m.research.turnStats.forumCited} cited</div>}
                       {m.research.turnStats.independentFound!=null && <div>Independent articles · {m.research.turnStats.independentFound} available · {m.research.turnStats.independentCited} cited</div>}
                       {m.research.turnStats.feedbackFound!=null && <div>New community index · {m.research.turnStats.feedbackFound} found · {m.research.turnStats.feedbackCited} cited</div>}
                       {m.research.turnStats.archiveFound != null && <div>Archived reports · {m.research.turnStats.archiveFound} found · {m.research.turnStats.archiveCited} cited</div>}
                      {m.research.turnStats.mappingErrors != null && <div>Citations · {m.research.turnStats.filteredMarkers} filtered · {m.research.turnStats.mappingErrors} unmatched or conflicting</div>}
                      {m.research.turnStats.claimChecks && <div>Excerpt checks · {m.research.turnStats.claimChecks.matched} matched · {m.research.turnStats.claimChecks.unknown} inconclusive · {m.research.turnStats.claimChecks.removed} removed</div>}
                      <div>Citation links · {m.research.turnStats.firstPass} · {m.research.turnStats.tokens ?? "—"} tokens</div>
                      {m.research.turnStats.stepsFilled != null && <div>Default troubleshooting steps · {m.research.turnStats.stepsFilled}</div>}
                    </details>
                  )}
                  {!preview && (m.failure || (!busy && !m.content.trim())) && (
                    <p>
                      {playerError(
                        m.failure,
                        m.pending ? "Reply interrupted. Your question is saved. Retry when ready." : "No answer was generated. Please retry.",
                      )}
                    </p>
                  )}
                  {!preview &&
                    !busy &&
                    i === messages.length - 1 &&
                    !m.failure?.includes("Provider quota exhausted") &&
                    (m.failure ||
                      m.degraded ||
                      !m.content.trim()) &&
                    messages[i - 1]?.role === "user" && !messages[i - 1]?.screenshot && (
                      <button
                        onClick={() =>
                          send(messages[i - 1].content, messages[i - 1].items)
                        }
                      >
                        Retry answer
                      </button>
                    )}
                  {m.rows && <Table rows={m.rows} preview={preview} />}
                  {!writing && !preview && m.content && (
                    <div className={s.replyActions}>
                      {!busy && !file && !m.degraded && m.research && i === messages.length - 1 &&
                        messages[i - 1]?.role === "user" && !messages[i - 1].items && !messages[i - 1].screenshot && (
                          <button type="button" title="Send this question again using fresh sources. Counts as a new question."
                            onClick={() => void send(messages[i - 1].content)}>
                            Ask again
                          </button>
                        )}
                      <button
                        aria-label="Copy"
                        onClick={() => navigator.clipboard.writeText(m.content)}
                      >
                        <Copy size={15} />
                      </button>
                      {m.receipt && !m.degraded && !m.failure && !m.pending && (
                        <ReplyFeedback key={m.receipt} receipt={m.receipt} value={m.feedback}
                          onSaved={feedback=>set(old=>old.map(chat=>
                            chat.sessionId===current.sessionId ? {
                              ...chat, messages:chat.messages.map(msg=>
                                msg.receipt===m.receipt ? {...msg, feedback} : msg)
                            } : chat
                          ))} />
                      )}
                    </div>
                  )}
                  {!preview &&
                    ready &&
                    !writing && (m === newReply || (m.receipt && m.receipt===newReply?.receipt) || m.follow) &&
                    settings.ai &&
                    !busy &&
                    !m.failure &&
                    !m.degraded &&
                    m.content.trim() &&
                    i === messages.length - 1 &&
                    messages[i - 1]?.role === "user" && (
                      <RelatedQuestions
                        key={`${index}:${i}:${messages[i - 1].content}:${m.content}`}
                        question={messages[i - 1].content}
                        answer={m.content}
                        history={messages.slice(0, i - 1)}
                        patch={
                          "patch" in current
                            ? (current.patch ?? undefined)
                            : conversationPatch(messages)
                        }
                        saved={m.follow}
                        disabled={!!file}
                        onLoaded={(follow) =>
                          set(old=>old.map(chat=>chat.sessionId !== current.sessionId ? chat : {
                            ...chat,
                            messages: chat.messages.map((entry, j) =>
                              j === i
                                ? { ...entry, follow, followWithHistory: true }
                                : entry,
                            ),
                          }))
                        }
                        onSelect={(text) => void send(text)}
                      />
                    )}
                </div>
              </div>
            );
          })}
        </div>
        <div className={s.compose}>
          {jump && <button onClick={() => offer(false)}>Jump to latest</button>}
          {context.map((c) => (
            <button
              key={c.id}
              disabled={!!busy}
              onClick={() =>
                update({
                  context: context.filter((v) => v.id !== c.id),
                  starters: undefined, stage: undefined, patch: undefined,
                  ...(current.prefilled || pagePrompts?.questions.includes(draft)
                    ? { draft: "" }
                    : {}),
                })
              }
            >
              {c.name} ×
            </button>
          ))}
          {file && (
            <div className={s.attachment}>
              <button type="button" aria-label="Open preview" disabled={!url}
                onClick={() => photoPreview.current?.showModal()}>
                <span className={s.thumb} style={{ backgroundImage: "url(" + url + ")" }} />
              </button>
              <dialog ref={photoPreview} className={s.photoPreview} aria-label="Screenshot preview">
                {url && <Image unoptimized src={url} alt="Selected screenshot" width={1200} height={900} />}
                <div>
                  <button type="button" disabled={!!busy} onClick={() => {
                    photoPreview.current?.close();
                    void readImage();
                  }}>Extract stats only</button>
                  <button type="button" aria-label="Close preview" onClick={() => photoPreview.current?.close()}>
                    <X size={20} />
                  </button>
                </div>
              </dialog>
              <button type="button" aria-label="Remove screenshot" disabled={!!busy}
                onClick={() => { attach(undefined); warn(""); input.current?.focus(); }}><X size={18}/></button>
            </div>
          )}
          <div className={s.input}>
            {settings.vision && (
              <label title="Add screenshot · PNG, JPEG or WebP up to 4 MB">
                <Plus size={22} aria-hidden="true"/>
                <input
                  type="file"
                  disabled={!!busy}
                  aria-label={file ? "Replace screenshot" : "Add screenshot"}
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => { pick(e.target.files?.[0]); e.target.value=""; }}
                />
              </label>
            )}
            <textarea
              aria-label="Ask the assistant"
              data-composer=""
              ref={input}
              rows={1}
              maxLength={6000}
              id="question"
              placeholder={busy ? "Waiting for a reply…" : file ? "Ask about this screenshot or send it as is…" : messages.length ? "Ask a follow-up…" : "Ask about your build, gear or a mechanic…"}
              readOnly={!!busy}
              value={draft}
              onPaste={(e) => { if (settings.vision && e.clipboardData.files.length) { e.preventDefault(); pick(e.clipboardData.files[0]); } }}
              onChange={(e) => update({ draft: e.target.value })}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  e.nativeEvent.keyCode !== 229
                ) {
                  e.preventDefault();
                  if (!e.repeat) void send();
                }
              }}
            />
            <button
              aria-label={busy ? "Stop" : "Send"}
              onClick={() => (busy ? abort.current?.abort() : send())}
            >
              {busy ? "Stop" : <ArrowUp />}
            </button>
          </div>
          <div className={s.chatNotice}>
            <small role="status">
              {(busy && (file ? busy : "Stay on this page for your reply. Stop to edit.")) ||
                error ||
                (!settings.ai ? "AI offline · local search and calculations available"
                  : <>AI can make mistakes. Verify in-game. <a href="/legal/ai-disclaimer">AI details</a> · <a href="/legal/privacy-policy#ai">Waffo and Tencent Cloud data use</a></>)}
            </small>
            <a className={s.chatPlans} href="/pricing">View subscription plans</a>
          </div>
        </div>
      </div>
    </section>
  );
  return panel ? createPortal(workspace, panel) : workspace;
}
