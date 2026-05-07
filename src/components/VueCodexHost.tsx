import { useEffect, useRef } from "react";
import { createApp, type App as VueApp } from "vue";
import { ENEMY_LIST, FUSION_TREE, PUDDING_LIST } from "../gameData";
import PuddingCodex from "../vue/PuddingCodex.vue";

export default function VueCodexHost() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const app: VueApp = createApp(PuddingCodex, {
      puddings: PUDDING_LIST,
      enemies: ENEMY_LIST,
      fusionRecipes: FUSION_TREE,
    });

    app.mount(hostRef.current);

    return () => {
      app.unmount();
    };
  }, []);

  return <div ref={hostRef} className="vue-codex-host" />;
}
