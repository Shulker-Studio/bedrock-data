import React from "react";
import { createRoot } from "react-dom/client";
import "@shulker-studio/bedrock-ui/overlays.css";
import "@shulker-studio/bedrock-ui/ui-components.css";
import "../styles/classic.css";
import { TrimsPage } from "../pages/TrimsPage";

createRoot(document.getElementById("root")!).render(<TrimsPage />);
