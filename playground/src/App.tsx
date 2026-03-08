import { useState, useEffect } from "react";
import { FetchControlledImage } from "fetch-controlled-image";

// 使用 picsum.photos 作为测试图片源
const getImageUrl = (id: number, width = 300, height = 200) =>
  `https://picsum.photos/id/${id}/${width}/${height}`;

// 模拟慢速图片 URL（延迟加载）
const getSlowImageUrl = (id: number, width = 300, height = 200, delay = 2000) =>
  `https://picsum.photos/id/${id}/${width}/${height}?delay=${delay}`;

// 占位图
const FALLBACK_IMAGE =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjZTBlMGUwIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxNiIgZmlsbD0iIzk5OSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkZhbGxiYWNrPC90ZXh0Pjwvc3ZnPg==";

function App() {
  const [imageCount, setImageCount] = useState(12);
  const [useControlled, setUseControlled] = useState(true);
  const [loadTimes, setLoadTimes] = useState<Record<string, number>>({});
  const [loadedCount, setLoadedCount] = useState<{
    controlled: number;
    native: number;
  }>({
    controlled: 0,
    native: 0,
  });
  const [startTime, setStartTime] = useState<number>(0);

  const imageIds = [
    10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160,
  ];

  const handleLoad = (id: number) => {
    const now = Date.now();
    setLoadTimes(prev => ({
      ...prev,
      [id]: now - startTime,
    }));
    setLoadedCount(prev => ({
      ...prev,
      [useControlled ? "controlled" : "native"]:
        prev[useControlled ? "controlled" : "native"] + 1,
    }));
  };

  const resetTest = () => {
    setLoadTimes({});
    setLoadedCount({ controlled: 0, native: 0 });
    setStartTime(Date.now());
  };

  useEffect(() => {
    setStartTime(Date.now());
  }, [imageCount, useControlled]);

  const avgLoadTime =
    Object.values(loadTimes).length > 0
      ? Math.round(
          Object.values(loadTimes).reduce((a, b) => a + b, 0) /
            Object.values(loadTimes).length
        )
      : 0;

  return (
    <div className="app">
      <header className="header">
        <h1>FetchControlledImage Playground</h1>
        <p>对比 FetchControlledImage 组件与原生 img 标签的加载效果</p>
      </header>

      <div className="controls">
        <div className="control-group">
          <label>
            <input
              type="checkbox"
              checked={useControlled}
              onChange={e => {
                setUseControlled(e.target.checked);
                resetTest();
              }}
            />
            使用 FetchControlledImage
          </label>
        </div>

        <div className="control-group">
          <label>图片数量：</label>
          <select
            value={imageCount}
            onChange={e => {
              setImageCount(Number(e.target.value));
              resetTest();
            }}
          >
            <option value={6}>6 张</option>
            <option value={12}>12 张</option>
            <option value={24}>24 张</option>
            <option value={48}>48 张</option>
          </select>
        </div>

        <button onClick={resetTest} className="reset-btn">
          重新测试
        </button>
      </div>

      <div className="stats">
        <div className="stat-card">
          <h3>已加载</h3>
          <div className="stat-value">
            {useControlled ? loadedCount.controlled : loadedCount.native} /{" "}
            {imageCount}
          </div>
        </div>
        <div className="stat-card">
          <h3>平均加载时间</h3>
          <div className="stat-value">{avgLoadTime} ms</div>
        </div>
        <div className="stat-card">
          <h3>当前模式</h3>
          <div className="stat-value">
            {useControlled ? "FetchControlledImage" : "原生 img"}
          </div>
        </div>
      </div>

      <div className="comparison">
        <div className="comparison-section">
          <h2>{useControlled ? "FetchControlledImage" : "原生 img 标签"}</h2>
          <div className="image-grid">
            {Array.from({ length: imageCount }, (_, i) => {
              const imageId = imageIds[i % imageIds.length];
              const imageUrl = getImageUrl(imageId, 300, 200);

              if (useControlled) {
                return (
                  <div key={imageId + i} className="image-item">
                    <FetchControlledImage
                      src={imageUrl}
                      fallback={FALLBACK_IMAGE}
                      alt={`测试图片 ${imageId}`}
                      onLoad={() => handleLoad(imageId + i)}
                    />
                    {loadTimes[imageId + i] && (
                      <div className="load-time">
                        {loadTimes[imageId + i]}ms
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={imageId + i} className="image-item">
                  <img
                    src={imageUrl}
                    alt={`测试图片 ${imageId}`}
                    onLoad={() => handleLoad(imageId + i)}
                    onError={e => {
                      (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
                    }}
                  />
                  {loadTimes[imageId + i] && (
                    <div className="load-time">{loadTimes[imageId + i]}ms</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="info-section">
        <h3>测试说明</h3>
        <ul>
          <li>
            <strong>FetchControlledImage 模式：</strong>
            使用 fetch + AbortController 控制图片加载，绕过浏览器并发请求限制
          </li>
          <li>
            <strong>原生 img 模式：</strong>
            使用标准 &lt;img&gt; 标签，受浏览器同域并发限制（通常 6 个）
          </li>
          <li>
            <strong>加载时间：</strong>
            显示从页面开始到图片加载完成的毫秒数
          </li>
          <li>
            <strong>建议测试：</strong>
            尝试加载 24 或 48 张图片，观察两种模式的加载顺序和时间差异
          </li>
        </ul>
      </div>
    </div>
  );
}

export default App;
