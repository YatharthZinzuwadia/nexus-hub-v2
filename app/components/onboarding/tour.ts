"use client";

import { createContext, useContext } from "react";
import type { Layer } from "./LayerStack";

/** Which layer the tour is on. The layout draws it, the second step picks it. */
export const TourContext = createContext<{ layer: Layer; pick: (layer: Layer) => void }>({ layer: "map", pick: () => {} });
export const useTour = () => useContext(TourContext);
