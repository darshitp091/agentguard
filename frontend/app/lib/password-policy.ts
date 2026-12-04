export const PASSWORD_MIN_LENGTH = 12;

export interface PasswordRequirement {
  id: "length" | "lowercase" | "uppercase" | "number" | "symbol";
  label: string;
  met: boolean;
}

export function getPasswordRequirements(password: string): PasswordRequirement[] {
  return [
    {
      id: "length",
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      id: "lowercase",
      label: "One lowercase letter",
      met: /[a-z]/.test(password),
    },
    {
      id: "uppercase",
      label: "One uppercase letter",
      met: /[A-Z]/.test(password),
    },
    {
      id: "number",
      label: "One number",
      met: /\d/.test(password),
    },
    {
      id: "symbol",
      label: "One symbol",
      met: /[!-/:-@[-`{-~]/.test(password),
    },
  ];
}
