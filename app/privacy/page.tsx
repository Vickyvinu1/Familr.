import type { Metadata } from "next";
import Link from "next/link";
import { aiMode } from "@/lib/ai/openai";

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
          <li>For places you keep from the map: which place it is, whether it’s saved, to do or been, the days you went and your own note. Only you can see these.</li>
          <li>Places you recommend to a circle, with your note. Everyone in that circle sees them with your name, until you take them back or leave the circle.</li>
        </ul>
        <p>It stays until you delete it or your account. Deleting your account, at the bottom of Home, deletes everything tied to it.</p>
      </section>
      <section>
        <h2>What stays in your browser</h2>
        <p>Your search choices and what you eat stay on your device. So does your sign-in. When you look for places on the map, your browser searches a list it has already downloaded, so your words go to nobody. If you ask or invite someone, what you send is a message to them.</p>
      </section>
      <section>
        <h2>Your location</h2>
        <p>The map opens on an area you choose. If you press “Use my location instead”, your browser asks you first. Your browser uses your position to sort the list, and familr never receives it, stores it or shows it to anyone. The map then loads the part of the city around you, so the map’s provider can tell roughly where you are looking. Press “Stop using my location”, or leave the page, and it’s forgotten.</p>
      </section>
      <section>
        <h2>The map</h2>
        <p>The list of places comes from OpenStreetMap, and familr keeps its own copy. The map’s background comes from OpenFreeMap. When a map is on your screen, <a href="https://openfreemap.org/privacy/" target="_blank" rel="noreferrer">OpenFreeMap</a> gets the part of the city it shows and what any website receives, such as your IP address. It doesn’t get your name, your email, your search words or the places you keep. Nothing goes to it until you look for something on the map. Links to Google Maps and OpenStreetMap send nothing until you follow them.</p>
      </section>
      <section>
        <h2>Who else handles it</h2>
        <p>Supabase stores the data in Mumbai, Vercel runs the site and Resend sends sign-in emails. Where a page offers suggestions from AI, it says so and tells you what is sent before you send it.</p>
      </section>
      {aiMode() === "off" ? null : (
        <section>
          <h2>Suggestions from AI</h2>
          <p>“Talk it through” sends what you write, the open plans, outings and communities on familr, and the notes about your taste that you agreed to keep, to OpenAI. It doesn’t send your name, email, location, saved places, recommendations, food choices or connections. familr doesn’t keep the conversation. It only keeps a note if you say yes, and you can remove each one on that page.</p>
          <p>On “How familr works”, your question goes to OpenAI too, without your name. When you practise, so does what you write to an AI member and what it wrote back. Practice stays in your browser, and familr doesn’t receive it.</p>
          <p>When you ask for more, such as planning a day or fitting your routine to a change, it also sends what that needs: what you have planned and where you’ve been on familr, how often, and your choices of activity, area, company, budget and free time. When you ask who to get back in touch with, it sends what you went to together, never who they are. The page lists what goes before you press the button.</p>
          <p>OpenAI doesn’t use it to train its models. It can keep a copy for up to 30 days to check for misuse, or longer if the law requires it. <a href="https://developers.openai.com/api/docs/guides/your-data" target="_blank" rel="noreferrer">How OpenAI handles it</a></p>
        </section>
      )}
      {contact ? <section><h2>Questions</h2><p>Write to <a href={`mailto:${contact}`}>{contact}</a> to ask about your data or have something corrected.</p></section> : null}
      <p className="muted">Last changed on 23 December 2026. See also the <Link href="/terms">terms of use</Link>.</p>
    </article>
  );
}
