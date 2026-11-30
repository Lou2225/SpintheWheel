"use client";

import { FieldValidationMessage } from "@/components/ui/field-validation-message";
import { InfoTooltip } from "@/components/ui/tooltip";
import type { ReactNode } from "react";

export interface FormFieldProps {
  htmlFor?: string;
  label: string;
  tooltip?: string;
  error?: string | null;
  errorId?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Standardized reusable FormField wrapper combining uppercase mono label,
 * optional operational `<InfoTooltip />`, input slot, and localized validation message.
 */
export function FormField({
  htmlFor,
  label,
  tooltip,
  error,
  errorId,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between gap-1.5">
        {htmlFor ? (
          <label
            htmlFor={htmlFor}
            className="font-mono-tech truncate text-[10px] font-bold tracking-wider text-white/75 uppercase"
          >
            {label}
          </label>
        ) : (
          <span className="font-mono-tech truncate text-[10px] font-bold tracking-wider text-white/75 uppercase">
            {label}
          </span>
        )}
        {tooltip && <InfoTooltip content={tooltip} />}
      </div>
      {children}
      {error && errorId && <FieldValidationMessage id={errorId} message={error} />}
    </div>
  );
}
