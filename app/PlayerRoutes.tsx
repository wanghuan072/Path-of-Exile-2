import { routesFor } from "./player-routes";
import s from "./player-routes.module.css";

export function PlayerRoutes({ path }: { path: string }) {
  const guide = routesFor(path);
  if (!guide) return null;
  return (
    <section className={s.routes}>
      <h2>{guide.title}</h2>
      <div>
        {guide.rows.map(([heading, body, label, href]) => (
          <article key={heading}>
            <h3>{heading}</h3>
            <p>{body}</p>
            <a href={href} rel={href.includes("?") ? "nofollow" : undefined}>
              {label} <span aria-hidden="true">↗</span>
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
