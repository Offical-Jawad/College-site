import { useEffect, useState } from "react";
import "./LoadingScreen.css";

export default function LoadingScreen({ children }) {
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let value = 0;

    const progressTimer = setInterval(() => {
      value += Math.floor(Math.random() * 8) + 3;

      if (value >= 100) {
        value = 100;
        clearInterval(progressTimer);
      }

      setProgress(value);
    }, 120);

    const loadingTimer = setTimeout(() => {
      setProgress(100);
      setLoading(false);
    }, 2500);

    return () => {
      clearInterval(progressTimer);
      clearTimeout(loadingTimer);
    };
  }, []);

  return (
    <>
      {loading ? (
        <div className="ggcc-loader">
          <div className="loader-content">
            <div className="loader-logo">
              <span>G</span>
              <div className="loader-logo-ring"></div>
            </div>

            <h1>GGCC</h1>

            <h2>
              Government Graduate College
              <br />
              of Commerce Kamoke
            </h2>

            <p className="loader-subtitle">
              Learning Today, Leading Tomorrow
            </p>

            <div className="loader-spinner"></div>

            <div className="loader-progress">
              <div
                className="loader-progress-fill"
                style={{ width: `${progress}%` }}
              ></div>
            </div>

            <div className="loader-status">
              <span>Loading Portal...</span>
              <span>{progress}%</span>
            </div>
          </div>

          <div className="loader-footer">
            © {new Date().getFullYear()} GGCC Kamoke. All Rights Reserved. • Founder:{" "}
            <strong style={{ color: "#58e0b5" }}>Muhammad Jawad</strong>
          </div>
        </div>
      ) : (
        <div className="ggcc-app-ready">{children}</div>
      )}
    </>
  );
}
