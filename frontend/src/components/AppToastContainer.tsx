import { ToastContainer } from "react-toastify";
import { usePreferences } from "../preferences/PreferencesContext";

export function AppToastContainer() {
  const { resolvedMode, language } = usePreferences();
  return <ToastContainer position="bottom-center" theme={resolvedMode} rtl={language === "ar"} autoClose={3000} hideProgressBar />;
}
