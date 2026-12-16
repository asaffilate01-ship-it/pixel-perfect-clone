import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, createMemoryHistory, Outlet, RouterProvider } from "@tanstack/react-router";
import { BoardSession } from "@/routes/arcade_.board";
import { QUESTION_BOARD_MODES, type BoardMode } from "@/lib/boardSession";
import { EntitlementsProvider } from "@/lib/entitlements";
import { accountId, initialPro, params, releaseAnswer, state } from "./backend";
import "@/styles.css";

const mode = params.get("mode") as BoardMode;
if (!QUESTION_BOARD_MODES.includes(mode)) throw Error("Unknown fixture mode");
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
const root = createRootRoute({component: Outlet});
const board = createRoute({getParentRoute:()=>root, path:"/arcade/board", component:()=> <BoardSession mode={mode}/>});
const arcade = createRoute({getParentRoute:()=>root, path:"/arcade", component:()=> <p>Fixture arcade</p>});
const rules = createRoute({getParentRoute:()=>root, path:"/arcade/rules", component:()=> <p>Fixture rules</p>});
const upgrade = createRoute({getParentRoute:()=>root, path:"/upgrade", component:()=> <p>Fixture upgrade (no purchase)</p>});
const router = createRouter({routeTree:root.addChildren([board,arcade,rules,upgrade]), history:createMemoryHistory({initialEntries:["/arcade/board"]})});
Object.assign(window, { boardFixture: {
  state,
  releaseAnswer,
  setMembership(pro: boolean) {
    queryClient.setQueryData(["entitlements",accountId], { pro_active:pro, ad_free:pro });
  },
  initialPro,
}});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}><EntitlementsProvider><RouterProvider router={router}/></EntitlementsProvider></QueryClientProvider>,
);
