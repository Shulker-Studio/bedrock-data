import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/assets/mc-overlays.css";
import "../styles/classic.css";
import { DevPage } from "../pages/DevPage";

createRoot(document.getElementById("root")!).render(<DevPage />);
