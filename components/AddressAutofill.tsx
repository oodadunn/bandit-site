"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { MapPin } from "lucide-react";
import {
  getMapboxAccessToken,
  parseMapboxAddressFeature,
  type MapboxAddressParts,
} from "@/lib/mapbox";

export type AddressParts = MapboxAddressParts;

interface AddressAutofillProps {
  value: string;
  onSelect: (parts: AddressParts) => void;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  fillMode?: "full" | "street";
  showIcon?: boolean;
  id?: string;
  name?: string;
  autoComplete?: string;
  invalid?: boolean;
}

interface Suggestion {
  mapbox_id: string;
  name: string;
  full_address: string;
  place_formatted: string;
}

export default function AddressAutofill({
  value,
  onSelect,
  onChange,
  required = false,
  placeholder = "Start typing an address...",
  fillMode = "full",
  showIcon = true,
  id,
  name,
  autoComplete = "street-address",
  invalid = false,
}: AddressAutofillProps) {
  const token = getMapboxAccessToken();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sessionToken = useRef(
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`
  );

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const fetchSuggestions = useCallback(
    async (query: string) => {
      if (!token || query.length < 3) {
        setSuggestions([]);
        setOpen(false);
        return;
      }
      try {
        const url = new URL("https://api.mapbox.com/search/searchbox/v1/suggest");
        url.searchParams.set("q", query);
        url.searchParams.set("access_token", token);
        url.searchParams.set("session_token", sessionToken.current);
        url.searchParams.set("country", "US");
        url.searchParams.set("types", "address,place");
        url.searchParams.set("limit", "5");
        url.searchParams.set("language", "en");

        const res = await fetch(url.toString());
        if (!res.ok) {
          setSuggestions([]);
          setOpen(false);
          return;
        }
        const data = await res.json();
        const next = (data.suggestions ?? []).map((s: Record<string, string>) => ({
          mapbox_id: s.mapbox_id,
          name: s.name,
          full_address: s.full_address ?? s.name,
          place_formatted: s.place_formatted ?? "",
        }));
        setSuggestions(next);
        setOpen(next.length > 0);
        setActiveIdx(-1);
      } catch {
        setSuggestions([]);
        setOpen(false);
      }
    },
    [token]
  );

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    onChange(val);
    if (!token) return;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(val), 250);
  };

  const applyParts = (parts: AddressParts) => {
    onChange(fillMode === "street" ? parts.street || parts.full_address : parts.full_address);
    onSelect(parts);
  };

  const handleSelect = async (suggestion: Suggestion) => {
    setOpen(false);
    setSuggestions([]);

    if (!token) {
      applyParts({
        full_address: suggestion.full_address,
        street: suggestion.name,
        city: "",
        state: "",
        zip: "",
      });
      return;
    }

    try {
      const url = new URL(
        `https://api.mapbox.com/search/searchbox/v1/retrieve/${encodeURIComponent(suggestion.mapbox_id)}`
      );
      url.searchParams.set("access_token", token);
      url.searchParams.set("session_token", sessionToken.current);

      const res = await fetch(url.toString());
      if (!res.ok) throw new Error("retrieve failed");
      const data = await res.json();
      const parts = parseMapboxAddressFeature(data.features?.[0], suggestion);
      applyParts(parts);
      sessionToken.current =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}`;
    } catch {
      applyParts({
        full_address: suggestion.full_address,
        street: suggestion.name,
        city: "",
        state: "",
        zip: "",
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i < suggestions.length - 1 ? i + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i > 0 ? i - 1 : suggestions.length - 1));
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      handleSelect(suggestions[activeIdx]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        {showIcon && (
          <MapPin
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] pointer-events-none"
          />
        )}
        <input
          id={id}
          name={name}
          type="text"
          value={value}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          required={required}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`input-field ${showIcon ? "pl-9" : ""} ${invalid ? "input-field-error" : ""}`}
          aria-invalid={invalid}
          aria-autocomplete={token ? "list" : undefined}
          aria-expanded={token ? open : undefined}
          role={token ? "combobox" : undefined}
        />
      </div>

      {token && open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] shadow-xl overflow-hidden"
        >
          {suggestions.map((s, i) => (
            <li
              key={s.mapbox_id}
              role="option"
              aria-selected={i === activeIdx}
              onMouseDown={(event) => {
                event.preventDefault();
                handleSelect(s);
              }}
              onMouseEnter={() => setActiveIdx(i)}
              className={`flex items-start gap-2.5 px-3 py-2.5 cursor-pointer text-sm transition-colors ${
                i === activeIdx
                  ? "bg-[var(--green-bg)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-input)]"
              }`}
            >
              <MapPin
                size={14}
                className={`mt-0.5 shrink-0 ${
                  i === activeIdx ? "text-[var(--green-accent)]" : "text-[var(--text-tertiary)]"
                }`}
              />
              <div className="min-w-0">
                <div className="font-medium truncate">{s.name}</div>
                <div className="text-xs text-[var(--text-tertiary)] truncate">{s.place_formatted}</div>
              </div>
            </li>
          ))}
          <li className="px-3 py-1.5 text-[10px] text-[var(--text-muted)] border-t border-[var(--border-default)]">
            Powered by Mapbox
          </li>
        </ul>
      )}
    </div>
  );
}
