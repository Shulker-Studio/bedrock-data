import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/assets/mc-overlays.css";
import "../styles/classic.css";
import { BannerPage } from "../pages/BannerPage";

createRoot(document.getElementById("root")!).render(<BannerPage />);
