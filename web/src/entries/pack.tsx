import React from "react";
import { createRoot } from "react-dom/client";
import "../styles/classic.css";
import { PackStudioPage } from "../pages/PackStudioPage";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PackStudioPage />
  </React.StrictMode>
);
