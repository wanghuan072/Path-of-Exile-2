import s from "./site.module.css";
export default function Missing() {
  return (
    <main className={s.missing}>
      <div className={s.panel}>
        <small>404 · EXILE AI</small>
        <h1>Entry not found</h1>
        <p>This path ends here. Find another route through Wraeclast.</p>
        <a className={s.primary} href="/database">
          Search the database ↗
        </a>{" "}
        <a className={s.btn} href="/">
          Return home
        </a>
      </div>
    </main>
  );
}
