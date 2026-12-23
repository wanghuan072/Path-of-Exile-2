import { ArrowRight, FlaskConical, ScanText } from "lucide-react";
import { Thumb } from "./Thumb";
import { playerTools } from "./menu";
import s from "./tools.module.css";

const icons = {
  "/tools/item-analyzer": ScanText,
  "/tools/anoint-calculator": FlaskConical,
};

export function Hub({
  path,
  previews,
}: {
  path: string;
  previews: { name: string; image?: string }[][];
}) {
  const home = path === "/tools";
  return (
    <nav aria-label="Player tools" className={home ? s.cards : s.tabs}>
      {playerTools.map(({ href, title, art, detail, action }, i) => {
        const Icon = icons[href];
        return (
          <a
            key={href}
            href={href}
            aria-current={href === path ? "page" : undefined}
          >
            {home ? (
              <div
                className={s.cover}
                style={{ backgroundImage: "url(/images/" + art + ".webp)" }}
              >
                <span>
                  <Icon size={24} />
                </span>
              </div>
            ) : (
              <Icon size={18} />
            )}
            <strong>{title}</strong>
            {home && (
              <>
                <span>{detail}</span>
                <div className={s.preview}>
                  <>
                    {previews[i]?.map(({ name, image }, j) => (
                      <span key={j} title={name}>
                        <Thumb src={image} />
                      </span>
                    ))}
                    <small>
                      {i === 0
                        ? "Gear & orbs"
                        : previews[i]?.length
                          ? "Cataclysm"
                          : "Passives"}
                    </small>
                  </>
                </div>
                <b>
                  {action}
                  <ArrowRight size={17} />
                </b>
              </>
            )}
          </a>
        );
      })}
    </nav>
  );
}
