import React from "react";
import { Composition } from "remotion";
import { Zond5Short, ZOND5_FRAMES } from "./videos/zond5/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Zond5Short" component={Zond5Short} durationInFrames={ZOND5_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
