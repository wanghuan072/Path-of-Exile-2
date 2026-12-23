import { Waystone } from "./Waystone";
import { Guide } from "./Guide";
import s from "./tools.module.css";
export function MapCheck() {
  return (
    <section className={s.tools} id="map-checker">
      <div className={s.kicker}>Before you open a map</div>
      <h2>Waystone risk check</h2>
      <p>
        Pick your build and the modifiers on your Waystone, or paste its English
        item text.
      </p>
      <Waystone />
      <Guide path="waystone" />
    </section>
  );
}
