import { TEAM_EMAIL } from "../lib/format.js";
import { Topbar } from "../components/AppShell.js";

export function TermsPage() {
  return (
    <>
      <Topbar>
        <strong>Terms</strong>
      </Topbar>
      <main className="page page-narrow prose">
        <p className="notice is-info">Draft for approval. The Tele-Upchaar team has not approved this text yet.</p>
        <h1>Terms of use</h1>
        <ul>
          <li>You must be 18 or older, and work or volunteer for the NGO you list.</li>
          <li>The details you give must be true. Do not list an NGO you do not belong to.</li>
          <li>Use other NGOs' contact details only to propose working together. No selling, fundraising appeals to individuals, or spam.</li>
          <li>Refer only NGOs you know. Your NGO's name shows on every listing you refer.</li>
          <li>We may hide or remove a listing that breaks these terms, or that other NGOs report.</li>
          <li>The directory is free. We do not check every listing, so use your own judgement before working with an NGO.</li>
        </ul>
        <p>
          Questions: <a href={`mailto:${TEAM_EMAIL}`}>{TEAM_EMAIL}</a>
        </p>
      </main>
    </>
  );
}
