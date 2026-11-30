import React from "react";
import { createRoot } from "react-dom/client";
import "@shulker-studio/bedrock-ui/overlays.css";
import "@shulker-studio/bedrock-ui/ui-components.css";
import "../styles/classic.css";
import { FormPage } from "../pages/FormPage";

createRoot(document.getElementById("root")!).render(<FormPage />);
