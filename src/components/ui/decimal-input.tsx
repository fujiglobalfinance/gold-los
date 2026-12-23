import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Numeric field that keeps its own text buffer while the user types.
 *
 * Binding a number straight to <Input value={n}> makes decimals impossible:
 * "12." parses to 12, the field re-renders as "12" and the decimal point is
 * eaten. This component holds the raw text and only reports parsed values
 * upward, so "0.5", "12.", ".75" and "1.234" all type naturally.
 */
export type DecimalInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "type"
> & {
  value: number | null | undefined;
  onValueChange: (value: number) => void;
  /** Maximum digits allowed after the decimal point. 0 = integers only. */
  decimals?: number;
  /** Clamp lower bound applied on blur. */
  min?: number;
  /** Clamp upper bound applied on blur. */
  max?: number;
  /** Render empty instead of 0 when the value is zero. */
  blankWhenZero?: boolean;
};

function toText(value: number | null | undefined, blankWhenZero?: boolean): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "";
  if (blankWhenZero && value === 0) return "";
  return String(value);
}

export function DecimalInput({
  value,
  onValueChange,
  decimals = 2,
  min,
  max,
  blankWhenZero,
  className,
  onBlur,
  ...props
}: DecimalInputProps) {
  const [text, setText] = React.useState(() => toText(value, blankWhenZero));
  const [focused, setFocused] = React.useState(false);

  // Follow external changes (resets, recalculations) while not editing.
  React.useEffect(() => {
    if (focused) return;
    setText(toText(value, blankWhenZero));
  }, [value, blankWhenZero, focused]);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    const pattern = decimals > 0 ? new RegExp(`^\\d*(\\.\\d{0,${decimals}})?$`) : /^\d*$/;
    const cleaned = raw.replace(/[^0-9.]/g, "");
    if (cleaned !== "" && !pattern.test(cleaned)) return;
    setText(cleaned);
    const parsed = cleaned === "" || cleaned === "." ? 0 : Number(cleaned);
    if (!Number.isNaN(parsed)) onValueChange(parsed);
  }

  function handleBlur(event: React.FocusEvent<HTMLInputElement>) {
    setFocused(false);
    let parsed = text === "" || text === "." ? 0 : Number(text);
    if (Number.isNaN(parsed)) parsed = 0;
    if (min !== undefined && parsed < min) parsed = min;
    if (max !== undefined && parsed > max) parsed = max;
    onValueChange(parsed);
    setText(toText(parsed, blankWhenZero));
    onBlur?.(event);
  }

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className={cn("num text-right", className)}
      value={text}
      onFocus={(event) => {
        setFocused(true);
        props.onFocus?.(event);
      }}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
}
