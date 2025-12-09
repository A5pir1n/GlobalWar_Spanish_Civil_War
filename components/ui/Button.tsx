import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'danger' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  className = '', 
  ...props 
}) => {
  const baseStyles = "relative font-mono font-bold uppercase tracking-wider transition-all duration-75 active:top-[2px] active:shadow-none border-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:top-0";
  
  const variants = {
    primary: "bg-war-blue text-white border-war-blue-dim shadow-[0_4px_0_0_#1e3a8a] hover:bg-blue-400",
    danger: "bg-war-red text-white border-war-red-dim shadow-[0_4px_0_0_#7f1d1d] hover:bg-red-400",
    secondary: "bg-slate-700 text-slate-200 border-slate-900 shadow-[0_4px_0_0_#0f172a] hover:bg-slate-600",
    ghost: "bg-transparent text-slate-400 border-transparent shadow-none hover:text-white hover:bg-slate-800",
  };

  const sizes = {
    sm: "px-3 py-1 text-xs shadow-[0_2px_0_0_rgba(0,0,0,0.5)]",
    md: "px-6 py-2 text-sm",
    lg: "px-8 py-4 text-lg",
  };

  return (
    <button 
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};