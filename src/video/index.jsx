import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {OrbitLaunchVideo} from './OrbitLaunchVideo.jsx';
import {OrbitAiAssistantVideo} from './OrbitAiAssistantVideo.jsx';

const RemotionRoot = () => (
  <>
    <Composition
      id="OrbitLaunch"
      component={OrbitLaunchVideo}
      durationInFrames={900}
      fps={30}
      width={1920}
      height={1080}
    />
    <Composition
      id="OrbitAIAssistant"
      component={OrbitAiAssistantVideo}
      durationInFrames={540}
      fps={30}
      width={1920}
      height={1080}
    />
  </>
);

registerRoot(RemotionRoot);
