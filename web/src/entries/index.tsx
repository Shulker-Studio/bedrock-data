import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/assets/mc-overlays.css";
import "../styles/classic.css";
import { CatalogPage } from "../pages/CatalogPage";

createRoot(document.getElementById("root")!).render(<CatalogPage />);
