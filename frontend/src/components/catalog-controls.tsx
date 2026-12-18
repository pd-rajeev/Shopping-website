"use client";

import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Category } from "@/lib/catalog";

type FilterChoice = { value: string; label: string };

function FilterChoices({ name, label, initialValue, choices }: {
  name: string; label: string; initialValue: string; choices: FilterChoice[];
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <fieldset className="filter-field">
      <legend>{label}</legend>
      <details className="filter-disclosure" name="catalog-filter">
        <summary>
          <span>{choices.find((choice) => choice.value === value)?.label}</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="filter-choices">
          {choices.map((choice) => (
            <label key={choice.value}>
              <input type="radio" name={name} value={choice.value} checked={value === choice.value}
                onChange={() => setValue(choice.value)} />
              <span>{choice.label}</span>
            </label>
          ))}
        </div>
      </details>
    </fieldset>
  );
}

export function CatalogControls({ query, categories, options }: { query: string; categories: Category[]; options: string[] }) {
  const params = new URLSearchParams(query);
  const filter = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [formVersion, setFormVersion] = useState(0);
  const sort = params.get("sort") || "newest";
  const clearParams = new URLSearchParams();
  for (const key of ["q", "sort"]) {
    const value = params.get(key);
    if (value) clearParams.set(key, value);
  }
  const active = ["category", "size", "available"].filter((key) => params.has(key)).length;
  const selectedOption = params.get("size");
  const optionValues = selectedOption && !options.includes(selectedOption) ? [selectedOption, ...options] : options;
  const selectedCategory = params.get("category") || "";
  const categoryChoices = categories.map(({ slug, label }) => ({ value: slug, label }));
  if (selectedCategory && !categoryChoices.some((choice) => choice.value === selectedCategory)) {
    categoryChoices.unshift({ value: selectedCategory, label: selectedCategory });
  }
  return (
    <div className="catalog-controls">
      <button className="button button-outline" aria-haspopup="dialog" onClick={() => filter.current?.showModal()}>
        <SlidersHorizontal aria-hidden="true" size={17} /> Filter{active ? ` (${active})` : ""}
      </button>
      <label className="sort-control">
        <span className="sr-only">Sort products</span>
        <select
          value={sort}
          onChange={(event) => {
            params.set("sort", event.target.value);
            params.delete("page");
            router.push(`/shop?${params}`);
          }}
        >
          <option value="newest">Newest</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
        </select>
      </label>
      <dialog ref={filter} className="dialog filter-sheet" aria-labelledby="filter-title"
        onClose={() => setFormVersion((previous) => previous + 1)}>
        <div className="dialog-head">
          <h2 id="filter-title">Filter products</h2>
          <button type="button" className="icon-control" aria-label="Close filters" onClick={() => filter.current?.close()}><X aria-hidden="true" /></button>
        </div>
        <form key={formVersion} action="/shop" onSubmit={() => filter.current?.close()}>
          <input type="hidden" name="q" value={params.get("q") || ""} />
          <input type="hidden" name="sort" value={sort} />
          <div className="filter-body">
            <FilterChoices name="category" label="Category" initialValue={selectedCategory}
              choices={[{ value: "", label: "All categories" }, ...categoryChoices]} />
            <FilterChoices name="size" label="Size or option" initialValue={selectedOption || ""}
              choices={[{ value: "", label: "All options" }, ...optionValues.map((value) => ({ value, label: value }))]} />
            <label className="check-field">
              <input type="checkbox" name="available" value="true" defaultChecked={params.has("available")} />
              In stock only
            </label>
          </div>
          <div className="dialog-actions filter-actions">
            <button type="button" className="button button-outline" onClick={() => {
              filter.current?.close();
              router.push(clearParams.size ? `/shop?${clearParams}` : "/shop");
            }}>Clear all</button>
            <button type="submit" className="button button-dark">Apply filters</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
