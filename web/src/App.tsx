import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { LangProvider } from "./ui/lang";

const Report = lazy(() => import("./screens/report"));
const Responder = lazy(() => import("./screens/responder"));
const Console = lazy(() => import("./screens/console"));
const Volunteer = lazy(() => import("./screens/volunteer"));

export function App() {
  return (
    <LangProvider>
      <BrowserRouter>
        <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Report />} />
          <Route path="/case/:caseId" element={<Responder />} />
          <Route path="/console/*" element={<Console />} />
          <Route path="/volunteer/*" element={<Volunteer />} />
          <Route path="*" element={<Report />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </LangProvider>
  );
}
