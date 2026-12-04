import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: "default" | "glass" | "gradient";
}

export function Card({ children, variant = "default", className = "", ...props }: CardProps) {
  const variants = {
    default: "bg-slate-900/90 border border-slate-800 shadow-xl",
    glass: "bg-slate-900/60 backdrop-blur-xl border border-slate-800/80 shadow-2xl",
    gradient: "bg-gradient-to-br from-slate-900 via-slate-850 to-slate-900 border border-slate-750 shadow-xl",
  };

  return (
    <div className={`rounded-xl p-5 ${variants[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
}
