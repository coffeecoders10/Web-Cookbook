"use client";

import { startTransition } from "react";
import { DropdownMenu } from "radix-ui";
import { Check, CircleUserRound } from "lucide-react";
import { logout } from "@/lib/actions/auth";
import { useTheme, type Theme } from "./theme";

const THEMES: [Theme, string][] = [["system", "Match device"], ["light", "Light"], ["dark", "Dark"]];

/** `name` is null for a visitor, who only gets the appearance settings. */
export function AccountMenu({ name }: { name: string | null }) {
  const [theme, setTheme] = useTheme();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="icon-button" aria-label={name ? "Account and appearance" : "Appearance"}>
        <CircleUserRound size={22} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu card" align="end" sideOffset={4}>
          {name && (
            <>
              <DropdownMenu.Label className="menu-label">{name}</DropdownMenu.Label>
              <DropdownMenu.Separator className="menu-separator" />
            </>
          )}
          <DropdownMenu.Label className="menu-label">Theme</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
            {THEMES.map(([value, label]) => (
              <DropdownMenu.RadioItem key={value} value={value} className="menu-item">
                {label}
                <DropdownMenu.ItemIndicator>
                  <Check size={18} aria-hidden />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          {name && (
            <>
              <DropdownMenu.Separator className="menu-separator" />
              <DropdownMenu.Item className="menu-item" onSelect={() =>
                  startTransition(async () => {
                    await logout();
                    // A full load, so nothing of this account stays in the browser's memory.
                    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                    window.location.assign("/");
                  })
                }>
                Sign out
              </DropdownMenu.Item>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
