import { Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell.js";
import { InvitePage } from "./pages/InvitePage.js";
import { JoinPage } from "./pages/JoinPage.js";
import { ListPage } from "./pages/ListPage.js";
import { MyNgoPage } from "./pages/MyNgoPage.js";
import { NotFoundPage } from "./pages/NotFoundPage.js";
import { PrivacyPage } from "./pages/PrivacyPage.js";
import { ReferPage } from "./pages/ReferPage.js";
import { RequestsPage } from "./pages/RequestsPage.js";
import { SearchPage } from "./pages/SearchPage.js";
import { SignInPage } from "./pages/SignInPage.js";
import { TermsPage } from "./pages/TermsPage.js";

export function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<SearchPage />} />
        <Route path="/ngo/:id" element={<SearchPage />} />
        <Route path="/list" element={<ListPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/my-ngo" element={<MyNgoPage />} />
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="/refer" element={<ReferPage />} />
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppShell>
  );
}
