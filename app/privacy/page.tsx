import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy" };
export const dynamic = "force-dynamic";

export default function Page() {
  const contact = process.env.CONTACT_EMAIL;
  return (
    <article className="page narrow words">
      <h1>How familr uses your data</h1>
      <p className="lede">familr keeps what it needs to run your plans and places. It doesn’t sell any of it or show you adverts.</p>
      <section>
        <h2>What familr keeps</h2>
        <ul>
          <li>Your email address, to sign you in. Other members never see it.</li>
          <li>Your first name. People you join plans with see it. If you host or post, all members do.</li>
          <li>What you do here: plans, messages, posts, saved places, visits and connections.</li>
          <li>For places from Google Maps: the place’s ID, whether it’s saved, to do or been, the days you went and your own note. Only you can see these.</li>
        </ul>
        <p>It stays until you delete it or your account. Deleting your account, at the bottom of Home, deletes everything tied to it.</p>
      </section>
      <section>
        <h2>What stays in your browser</h2>
        <p>Your search choices and what you eat stay on your device. So does your sign-in.</p>
      </section>
      <section>
        <h2>Your location</h2>
        <p>The map opens on an area you choose. If you press “Use my location instead”, your browser asks you first. Your position then goes from your browser to Google to search around you. familr never receives it, stores it or shows it to anyone. Press “Stop using my location”, or leave the page, and it’s forgotten.</p>
      </section>
      <section>
        <h2>Google Maps</h2>
        <p>The map and the details of places come from Google. When you search or open your places, Google gets the area or position, your search words, the places you open, and what any website receives, such as your IP address. familr doesn’t send Google your name or email. The <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a> covers what Google does with it. Nothing goes to Google Maps until you search on the map or open a page with places from it.</p>
      </section>
      <section>
        <h2>Who else handles it</h2>
        <p>Supabase stores the data in Mumbai, Vercel runs the site and Resend sends sign-in emails. Where a page offers suggestions from AI, it says so and tells you what is sent before you send it.</p>
      </section>
      {contact ? <section><h2>Questions</h2><p>Write to <a href={`mailto:${contact}`}>{contact}</a> to ask about your data or have something corrected.</p></section> : null}
      <p className="muted">Last changed on 23 December 2026. See also the <Link href="/terms">terms of use</Link>.</p>
    </article>
  );
}
