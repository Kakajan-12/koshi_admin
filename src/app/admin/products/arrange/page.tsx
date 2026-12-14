'use client';

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ArrowDownIcon,
    ArrowUpIcon,
    Bars3Icon,
    CheckCircleIcon,
    ChevronDoubleDownIcon,
    ChevronDoubleUpIcon,
} from "@heroicons/react/20/solid";
import AdminShell, { PageHeader } from "@/Components/AdminShell";
import { Card } from "@/Components/ui/Card";
import { Alert } from "@/Components/ui/Form";
import { Badge, EmptyState, ErrorState, LoadingState } from "@/Components/ui/Feedback";
import { Thumb } from "@/Components/ui/Table";
import { formatMoney, uploadUrl } from "@/lib/api";
import { api, errorMessage } from "@/lib/http";

type Item = {
    id: number;
    main_image: string;
    product_name: string;
    category_name: string | null;
    product_availability: number;
    stock_quantity: number | null;
    min_price: number | null;
};

const ICON_BUTTON =
    "cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";

// Переставить элемент с позиции from на позицию to
const moveItem = <T,>(list: T[], from: number, to: number) => {
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
};

const sameOrder = (a: Item[], b: Item[]) => a.length === b.length && a.every((item, i) => item.id === b[i].id);

/**
 * Порядок сортировки «Recommended» в меню сайта. Перетаскивание мышью или кнопки;
 * каждое изменение сохраняется сразу (весь список целиком).
 */
const ArrangeProducts = () => {
    const [items, setItems] = useState<Item[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);

    // Перетаскивание: какой товар тащим и список до начала, чтобы понять, изменилось ли что-то
    const [dragId, setDragId] = useState<number | null>(null);
    const dragStart = useRef<Item[] | null>(null);
    // Отпустили на списке: dropEffect в dragend ненадёжен (в Safari всегда «none»), поэтому отмечаем сами
    const dropped = useRef(false);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setItems(await api<Item[]>("/api/admin/products/order"));
        } catch (err) {
            setError(errorMessage(err, "Could not load products"));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    // «Saved» гаснет через пару секунд
    useEffect(() => {
        if (!saved) return;
        const timer = setTimeout(() => setSaved(false), 2500);
        return () => clearTimeout(timer);
    }, [saved]);

    const save = async (next: Item[], previous: Item[]) => {
        setItems(next);
        setSaving(true);
        setSaveError(null);
        setSaved(false);
        try {
            await api("/api/admin/products/order", { method: "PUT", json: { ids: next.map((p) => p.id) } });
            setSaved(true);
        } catch (err) {
            setItems(previous);
            setSaveError(errorMessage(err, "Could not save the new order"));
        } finally {
            setSaving(false);
        }
    };

    const move = (from: number, to: number) => {
        if (saving || from === to || to < 0 || to >= items.length) return;
        save(moveItem(items, from, to), items);
    };

    const onDragStart = (e: React.DragEvent, id: number) => {
        if (saving) return e.preventDefault();
        dragStart.current = items;
        dropped.current = false;
        setDragId(id);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(id));
    };

    // Пока тащим — список перестраивается на лету, сохраняем по отпусканию
    const onDragOver = (e: React.DragEvent, overIndex: number) => {
        if (dragId === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const from = items.findIndex((p) => p.id === dragId);
        if (from !== -1 && from !== overIndex) setItems(moveItem(items, from, overIndex));
    };

    const onDragEnd = () => {
        const before = dragStart.current;
        dragStart.current = null;
        setDragId(null);
        if (!before) return;
        // Отпустили мимо списка или нажали Esc — возвращаем как было
        if (!dropped.current) {
            setItems(before);
            return;
        }
        if (!sameOrder(items, before)) save(items, before);
    };

    return (
        <AdminShell>
            <PageHeader
                title="Recommended order"
                description="The order of products when the menu is sorted by “Recommended” on the website. Drag a product or use the arrows — changes are saved automatically."
                back={{ href: "/admin/products", label: "Products" }}
            />

            {saveError && <div className="mb-4"><Alert>{saveError}</Alert></div>}

            <Card>
                <div className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-sm">
                    <p className="text-slate-500">New products appear at the top until you move them.</p>
                    <p className="shrink-0 text-slate-500" aria-live="polite">
                        {saving ? (
                            "Saving…"
                        ) : saved ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600">
                                <CheckCircleIcon className="size-4" /> Saved
                            </span>
                        ) : null}
                    </p>
                </div>

                {loading ? (
                    <LoadingState rows={8} />
                ) : error ? (
                    <ErrorState message={error} onRetry={load} />
                ) : items.length === 0 ? (
                    <EmptyState title="No products yet" description="Add products first, then arrange them here." />
                ) : (
                    <ol className="divide-y divide-slate-100" aria-busy={saving}>
                        {items.map((p, index) => {
                            const last = index === items.length - 1;
                            return (
                                <li
                                    key={p.id}
                                    draggable={!saving}
                                    onDragStart={(e) => onDragStart(e, p.id)}
                                    onDragOver={(e) => onDragOver(e, index)}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        dropped.current = true;
                                    }}
                                    onDragEnd={onDragEnd}
                                    className={`flex items-center gap-2 px-2 py-2.5 sm:gap-3 sm:px-4 ${
                                        dragId === p.id ? "bg-slate-50 opacity-60" : "bg-white"
                                    }`}
                                >
                                    <span
                                        className="hidden cursor-grab text-slate-400 active:cursor-grabbing sm:block"
                                        title="Drag to move"
                                        aria-hidden
                                    >
                                        <Bars3Icon className="size-5" />
                                    </span>
                                    <span className="w-6 shrink-0 text-right text-sm tabular-nums text-slate-400">{index + 1}</span>
                                    <Thumb src={uploadUrl(p.main_image)} alt="" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-medium text-slate-900">{p.product_name}</p>
                                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                            <span>{p.category_name ?? "No category"}</span>
                                            {p.min_price !== null && <span>from {formatMoney(p.min_price)}</span>}
                                            {p.stock_quantity === 0 && <Badge tone="red">Sold out</Badge>}
                                            {!p.product_availability && <Badge tone="amber">Pre-order</Badge>}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center">
                                        <button
                                            type="button"
                                            onClick={() => move(index, 0)}
                                            disabled={index === 0 || saving}
                                            aria-label={`Move ${p.product_name} to the top`}
                                            title="Move to the top"
                                            className={ICON_BUTTON}
                                        >
                                            <ChevronDoubleUpIcon className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => move(index, index - 1)}
                                            disabled={index === 0 || saving}
                                            aria-label={`Move ${p.product_name} up`}
                                            title="Move up"
                                            className={ICON_BUTTON}
                                        >
                                            <ArrowUpIcon className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => move(index, index + 1)}
                                            disabled={last || saving}
                                            aria-label={`Move ${p.product_name} down`}
                                            title="Move down"
                                            className={ICON_BUTTON}
                                        >
                                            <ArrowDownIcon className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => move(index, items.length - 1)}
                                            disabled={last || saving}
                                            aria-label={`Move ${p.product_name} to the bottom`}
                                            title="Move to the bottom"
                                            className={ICON_BUTTON}
                                        >
                                            <ChevronDoubleDownIcon className="size-4" />
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </Card>
        </AdminShell>
    );
};

export default ArrangeProducts;
