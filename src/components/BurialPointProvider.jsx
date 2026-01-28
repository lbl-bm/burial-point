import React, { createContext, useContext, useEffect, useRef } from "react";
import { BurialPoint } from "../index.js";

const BurialPointContext = createContext(null);

export function BurialPointProvider({
  children,
  appId,
  userId,
  reportUrl = "/api/burial/report",
  options = {},
}) {
  const burialPointRef = useRef(null);

  useEffect(() => {
    if (!burialPointRef.current) {
      const config = {
        appId,
        userId,
        report: {
          url: reportUrl,
          ...options.report,
        },
        ...options,
      };

      burialPointRef.current = new BurialPoint(config);
    }

    return () => {
      if (burialPointRef.current) {
        burialPointRef.current.destroy();
      }
    };
  }, [appId, userId, reportUrl]);

  const contextValue = {
    track: (eventName, data) => burialPointRef.current?.track(eventName, data),
    trackPV: (data) => burialPointRef.current?.trackPV(data),
    trackError: (error, extra) =>
      burialPointRef.current?.trackError(error, extra),
    flush: () => burialPointRef.current?.flush(),
    collectBaseInfo: () => burialPointRef.current?.collectBaseInfo(),
    instance: burialPointRef.current,
  };

  return (
    <BurialPointContext.Provider value={contextValue}>
      {children}
    </BurialPointContext.Provider>
  );
}

export function useBurialPoint() {
  const context = useContext(BurialPointContext);
  if (!context) {
    throw new Error("useBurialPoint must be used within a BurialPointProvider");
  }
  return context;
}

export default BurialPointProvider;
