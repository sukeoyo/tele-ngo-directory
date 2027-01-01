import { TEAM_EMAIL } from "../lib/format.js";
import { Topbar } from "../components/AppShell.js";

export function PrivacyPage() {
  return (
    <>
      <Topbar>
        <strong>Privacy notice</strong>
      </Topbar>
      <main className="page page-narrow prose">
        <p className="notice is-info">Draft for approval. The Tele-Upchaar team has not approved this text yet.</p>
        <h1>Privacy notice</h1>
        <p>The Tele-Upchaar NGO Directory helps NGOs in India find each other and work together. This notice says what we keep and why.</p>
        <h2>What we keep</h2>
        <ul>
          <li>Your sign-in email, from Google or the email link.</li>
          <li>Your NGO's listing: its name, place, type, areas of work, what it is open to and its description.</li>
          <li>The contact person's name, role, phone and WhatsApp number, which they agreed to share.</li>
          <li>Requests NGOs send each other, and who referred whom.</li>
        </ul>
        <h2>Who sees it</h2>
        <ul>
          <li>Anyone can see a listing's name, place, type and areas of work.</li>
          <li>Only NGOs whose contacts are confirmed see contact details and descriptions.</li>
          <li>We never sell your data or show it to advertisers.</li>
        </ul>
        <h2>Where it is stored</h2>
        <p>On Supabase, in its Mumbai region, and on Cloudflare. Emails are sent through Resend.</p>
        <h2>Your rights</h2>
        <p>
          You can edit your listing at any time from My NGO. To delete it, or to ask what we hold about you, write to{" "}
          <a href={`mailto:${TEAM_EMAIL}`}>{TEAM_EMAIL}</a>. We reply within 30 days.
        </p>
      </main>
    </>
  );
}
