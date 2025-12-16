import React from 'react';
import PixelBird from './components/PixelBird';

const App: React.FC = () => {
  return (
    <div className="w-full h-[100dvh] flex justify-center items-center bg-black overflow-hidden">
      <PixelBird />
    </div>
  );
};

export default App;