import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of use" };

export default function Page() {
  return (
    <article className="page narrow words">
      <h1>Terms of use</h1>
      <p className="lede">familr helps you find places, plans and people in Bengaluru. What you do with that is up to you.</p>
      <section>
        <h2>Using familr</h2>
        <ul>
          <li>You need to be 18 or older.</li>
          <li>Use your own first name, and treat people the way you’d want to be treated.</li>
          <li>Don’t use familr to sell things, collect people’s details or invite people who haven’t agreed.</li>
          <li>Reports are reviewed, and an account can be paused for harm to others.</li>
        </ul>
      </section>
      <section>
        <h2>Places and plans</h2>
        <p>Details can be wrong or out of date, so check hours, prices and access before you go. Other members host their own plans. familr doesn’t run them or check every host. In an emergency, call 112.</p>
      </section>
      <section>
        <h2>Places on the map</h2>
        <p>The list of places comes from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>, under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License</a>. You can <a href="/osm/places.json" download>download our copy</a> under the same licence. The map’s background is from <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>. Volunteers keep the list up to date, so a place can be missing, have moved or have closed.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>familr is an early version. Parts of it may change or stop. You can delete your account at any time, at the bottom of Home.</p>
      </section>
      <p className="muted">Last changed on 23 December 2026. See also <Link href="/privacy">how familr uses your data</Link>.</p>
    </article>
  );
}
