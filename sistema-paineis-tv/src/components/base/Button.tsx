import React from 'react';
import { ButtonSpinner } from './LoadingSpinner';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses = `
    inline-flex items-center justify-center font-medium rounded-lg
    transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2
    disabled:opacity-50 disabled:cursor-not-allowed
    active:scale-95
  `;

  const variants = {
    primary: `
      bg-blue-600 hover:bg-blue-700 text-white shadow-sm hover:shadow-md
      focus:ring-blue-500
    `,
    secondary: `
      bg-gray-600 hover:bg-gray-700 text-white shadow-sm hover:shadow-md
      focus:ring-gray-500
    `,
    outline: `
      border border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500
      text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700
      focus:ring-gray-500
    `,
    ghost: `
      text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700
      focus:ring-gray-500
    `,
    danger: `
      bg-red-600 hover:bg-red-700 text-white shadow-sm hover:shadow-md
      focus:ring-red-500
    `,
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <button
      className={`${baseClasses} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading}
      aria-label={loading ? 'Carregando...' : undefined}
      {...props}
    >
      {loading ? (
        <span className="inline-flex items-center justify-center gap-2">
          <ButtonSpinner />
          <span>Carregando...</span>
        </span>
      ) : (
        <span className="relative z-10 inline-flex items-center justify-center gap-2">
          {children}
        </span>
      )}
    </button>
  );
};
