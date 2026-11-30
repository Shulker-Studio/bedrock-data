import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/assets/mc-overlays.css";
import "../styles/classic.css";
import { TextPage } from "../pages/TextPage";

createRoot(document.getElementById("root")!).render(<TextPage />);
