import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { GuestOnly, RequireAuth } from "./auth/routeGuards";
import { SocketProvider } from "./socket/SocketContext";
import { CallProvider } from "./calls/CallContext";
import { InstallPrompt } from "./components/InstallPrompt";
import { FullScreenLoader } from "./components/FullScreenLoader";

const WelcomePage = lazy(() => import("./pages/WelcomePage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));

export default function App() {
  return (
    <>
      <InstallPrompt />
      <Suspense fallback={<FullScreenLoader />}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route
            element={
              <SocketProvider>
                <CallProvider>
                  <ChatPage />
                </CallProvider>
              </SocketProvider>
            }
          >
            <Route path="/" element={null} />
            <Route path="/chat/:userId" element={null} />
          </Route>
        </Route>
        {/* Old URLs */}
        <Route path="/start-page" element={<Navigate to="/welcome" replace />} />
        <Route path="/sign-up" element={<Navigate to="/register" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </>
  );
}
