import React from "react";
import { copyText } from "../lib/cdn";

interface CopyCodeProps {
  value: string;
  onToast: (msg: string) => void;
  title?: string;
  stopPropagation?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

export function CopyCode({
  value,
  onToast,
  title,
  stopPropagation = true,
  style,
  children,
}: CopyCodeProps) {
  const handleCopy = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (stopPropagation) e.stopPropagation();
    copyText(value, onToast);
  };

  return (
    <code
      className="mc-copy"
      role="button"
      tabIndex={0}
      style={style}
      title={title || `点击复制 ${value}`}
      onClick={handleCopy}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCopy(e);
        }
      }}
    >
      {children ?? value}
    </code>
  );
}
