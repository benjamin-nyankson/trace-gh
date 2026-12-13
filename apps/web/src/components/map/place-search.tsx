'use client';

import { MapPin, Search, X } from 'lucide-react';
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { searchPlaces, type Place, type PlaceIndex } from '@/lib/map/places';

/**
 * Search for public places (Ghana's regions and their capitals), matched locally in the browser.
 * ARIA combobox: arrows move through results, Enter shows the region, Escape clears.
 */
export function PlaceSearch({
  index,
  onSelect,
  className,
}: {
  index: PlaceIndex | undefined;
  onSelect: (place: Place) => void;
  className?: string;
}): ReactNode {
  const id = useId();
  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const results = useMemo(() => (index ? searchPlaces(index, query) : []), [index, query]);
  const showList = open && query.trim().length > 0;
  const activePlace = results[active];

  const choose = (place: Place): void => {
    setQuery(place.label);
    setOpen(false);
    onSelect(place);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (results.length === 0 ? 0 : (a + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (results.length === 0 ? 0 : (a - 1 + results.length) % results.length));
    } else if (e.key === 'Enter') {
      if (showList && activePlace) {
        e.preventDefault();
        choose(activePlace);
      }
    } else if (e.key === 'Escape') {
      if (showList) setOpen(false);
      else setQuery('');
    }
  };

  return (
    <div className={cn('relative', className)}>
      <label htmlFor={id} className="sr-only">
        Search places
      </label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
      />
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        maxLength={60}
        disabled={!index}
        placeholder={index ? 'Search regions or capitals' : 'Loading places…'}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-describedby={hintId}
        aria-activedescendant={showList && activePlace ? `${id}-opt-${activePlace.id}` : undefined}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => {
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
        }}
        onKeyDown={onKeyDown}
        className="h-9 w-full rounded-md border border-border bg-surface/95 pr-8 pl-8 text-base text-text placeholder:text-muted focus-visible:border-accent-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-fg disabled:opacity-70"
      />
      {query ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setQuery('');
          }}
          className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-sm text-muted hover:text-text"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
      <p id={hintId} className="sr-only">
        Public places only: Ghana&apos;s 16 regions and their capitals. Choosing one shows the whole
        region.
      </p>
      <ul
        id={listId}
        role="listbox"
        aria-label="Matching places"
        hidden={!showList}
        className="absolute inset-x-0 top-10 z-5 max-h-72 overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-lg"
      >
        {results.map((place, i) => (
          <li
            key={place.id}
            id={`${id}-opt-${place.id}`}
            role="option"
            aria-selected={i === active}
            // mousedown, not click: it fires before the input's blur closes the list.
            onMouseDown={(e) => {
              e.preventDefault();
              choose(place);
            }}
            onMouseEnter={() => {
              setActive(i);
            }}
            className={cn(
              'flex cursor-pointer items-start gap-2 rounded-sm px-2 py-1.5',
              i === active && 'bg-inset',
            )}
          >
            <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted" />
            <span className="flex flex-col">
              <span className="font-medium">{place.label}</span>
              <span className="text-sm text-muted">{place.detail}</span>
            </span>
          </li>
        ))}
        {results.length === 0 ? (
          <li role="presentation" className="px-2 py-1.5 text-sm text-muted">
            No matching region or regional capital. Search covers public places only.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
