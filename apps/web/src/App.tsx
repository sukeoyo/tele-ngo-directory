import { Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell.js";
import { SearchPage } from "./pages/SearchPage.js";
import { SignInPage } from "./pages/SignInPage.js";
import { NotFoundPage } from "./pages/NotFoundPage.js";

export function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<SearchPage />} />
        <Route path="/ngo/:id" element={<SearchPage />} />
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppShell>
  );
}
