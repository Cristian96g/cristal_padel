import { ReactDOM, React, MotionConfigContext } from "./vendor/runtime.js";
import App from "./App.jsx";
import AdminApp from "./admin/AdminApp.jsx";
import "./styles.css";
ReactDOM.createRoot(document.getElementById("root")).render(
  React.createElement(
    MotionConfigContext.Provider,
    {
      value: {
        transformPagePoint: (point) => point,
        isStatic: false,
        reducedMotion: "user",
      },
    },
    React.createElement(
      location.pathname.startsWith("/admin") ? AdminApp : App,
    ),
  ),
);
