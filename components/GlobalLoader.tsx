import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const GlobalLoader = () => {
  const [loading, setLoading] = useState(false);
  const [fadeOut, setFadeOut] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setLoading(true);
    setFadeOut(false);
    
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => setLoading(false), 300);
    }, 800);

    return () => clearTimeout(timer);
  }, [location.pathname]);

  if (!loading) return null;

  return (
    <div className={`nova-loader ${fadeOut ? 'fade-out' : ''}`}>
      <div className="loader-overlay" />
      
      <div className="loader-content">
        <div className="spinner-container">
          <div className="spinner-outer">
            <div className="spinner-inner">
              {/* <div className="spinner-core">
              </div> */}
            </div>
          </div>
          <div className="pulse-ring" />
        </div>
      </div>

      <style>{`
        .nova-loader {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10000;
          opacity: 1;
          transition: opacity 0.3s ease-out;
        }
        .nova-loader.fade-out { opacity: 0; }
        .loader-overlay {
          position: absolute;
          top: 0; left: 0;
          width: 100%; height: 100%;
          background: rgba(15, 23, 42, 0.4);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
        }
        .loader-content {
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1;
        }
        .spinner-container {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .spinner-outer {
          width: 120px; height: 120px;
          border: 2px solid rgba(102, 126, 234, 0.1);
          border-top: 2px solid #667eea;
          border-radius: 50%;
          animation: spin 1.5s linear infinite;
          display: flex; align-items: center; justify-content: center;
        }
        .spinner-inner {
          width: 80px; height: 80px;
          border: 2px solid rgba(118, 75, 162, 0.1);
          border-right: 2px solid #764ba2;
          border-radius: 50%;
          animation: spin 1s linear infinite reverse;
          display: flex; align-items: center; justify-content: center;
        }
        .spinner-core {
          width: 40px; height: 40px;
          background: rgba(255, 255, 255, 0.9);
          border-radius: 50%;
          animation: pulse 2s ease-in-out infinite;
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
        }
        .logo { width: 28px; height: 28px; object-fit: contain; }
        .pulse-ring {
          position: absolute;
          width: 140px; height: 140px;
          border: 2px solid rgba(102, 126, 234, 0.3);
          border-radius: 50%;
          animation: pulseRing 2s ease-out infinite;
        }
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes pulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.1); opacity: 0.8; }
        }
        @keyframes pulseRing {
          0% { transform: scale(0.8); opacity: 1; }
          100% { transform: scale(1.2); opacity: 0; }
        }
        @media (max-width: 768px) {
          .spinner-outer { width: 100px; height: 100px; }
          .spinner-inner { width: 70px; height: 70px; }
          .spinner-core { width: 35px; height: 35px; }
          .pulse-ring { width: 120px; height: 120px; }
        }
      `}</style>
    </div>
  );
};

export default GlobalLoader;
