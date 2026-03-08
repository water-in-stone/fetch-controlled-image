import React, {
  useEffect,
  useRef,
  useState,
  ComponentType,
  ImgHTMLAttributes,
} from "react";

interface FetchControlledImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  /**
   * 图片地址
   */
  src: string;
  /**
   * 加载失败后 fallback 的图片地址
   */
  fallback?: string;
  /**
   * 加载成功后的回调
   */
  onLoad?: () => void;
  /**
   * 自定义的 img 元素，例如用 styled-component 写的图片组件
   */
  as?: ComponentType<ImgHTMLAttributes<HTMLImageElement>> | string;
  /**
   * 图片的描述
   */
  alt?: string;
  /**
   * 外部传入的 logger
   */
  logger?: any;
}

/**
 * 使用 fetch 控制图片加载的组件
 *
 * 特性：
 * 1. 使用 fetch + AbortController 接管图片加载
 * 2. 在组件卸载时自动取消未完成的请求
 * 3. 在 src 变化时取消旧请求并发起新请求
 * 4. 避免浏览器并发请求上限导致的排队问题
 * 5. 上报错误日志
 * 6. 在失败后尝试使用原始 src 来加载图片
 */
export const FetchControlledImage: React.FC<FetchControlledImageProps> = ({
  src,
  fallback,
  onLoad,
  as: Component = "img",
  alt = "",
  logger,
  ...imgProps
}) => {
  const [displaySrc, setDisplaySrc] = useState<string | undefined>(fallback);
  // 记录已成功加载并触发过 onLoad 的 src，用于防止 StrictMode 双重调用导致的重复计数
  const loadedSrcRef = useRef<string | undefined>();

  useEffect(() => {
    // 每次依赖更新时，先重置 displaySrc 为 fallback
    // 1. 处理 !src 的情况
    // 2. 防止 cleanup 中 revokeObjectURL 后，界面仍显示已失效的 Blob URL
    setDisplaySrc(fallback);

    if (!src) {
      return;
    }

    // 创建新的 AbortController
    const abortController = new AbortController();
    let objectUrl: string | undefined;
    // 标记当前 effect 实例是否仍然有效（用于防止 StrictMode 双重调用时 onLoad 重复触发）
    let isActive = true;

    // 完整的图片加载函数
    const loadImage = async () => {
      // 尝试用 src 加载图片，如果没有src，就用fallback
      const tryFallback = () => {
        if (src) {
          setDisplaySrc(src);
        } else if (fallback) {
          setDisplaySrc(fallback);
        }
      };

      try {
        // 对于图片资源，统一使用 omit 模式避免 CORS 问题
        // 因为图片可能会重定向到 CDN，而 CDN 的 CORS 配置是 Access-Control-Allow-Origin: *
        // 与 credentials: 'include' 不兼容
        const response = await fetch(src, {
          credentials: "omit",
          signal: abortController.signal,
        });

        if (abortController.signal.aborted) {
          return; // 组件已卸载
        }

        if (!response.ok) {
          // 如果请求成功了，但是因为各种原因没法拿到数据，则考虑回退成使用 src 的方式来加载图片
          tryFallback();
          return;
        }

        const blob = await response.blob();

        // 检查请求是否已被取消
        if (abortController.signal.aborted) {
          return;
        }

        // 验证是否为有效图片类型
        if (!blob.type.startsWith("image/")) {
          return;
        }

        // 创建 object URL
        objectUrl = URL.createObjectURL(blob);
        setDisplaySrc(objectUrl);
        // 只有当前 effect 实例仍有效，且该 src 尚未触发过 onLoad 时才调用
        // loadedSrcRef 跨 effect 实例共享，防止 StrictMode 双重调用导致重复计数
        if (isActive && loadedSrcRef.current !== src) {
          loadedSrcRef.current = src;
          onLoad?.();
        }
      } catch (error) {
        // 检查是否为中止错误（组件卸载导致）
        if (error instanceof Error && error.name === "AbortError") {
          return; // 正常的中止，不需要上报
        }

        // 1. 优先降级，保证用户体验
        // 使用原始的 src ，借助浏览器的图片加载机制，尽量让用户能看到图片
        tryFallback();

        // 2. 只有在降级后，才去探测 error 的原因
        // 这块逻辑比较重，可能会阻塞 JS 执行，所以必须放在 fallback 之后
        const mayBeCORSError =
          error instanceof TypeError &&
          error.message.toLowerCase().includes("failed to fetch");

        if (mayBeCORSError) {
          try {
            // no-cors 模式发送 HEAD 请求，验证资源是否存在
            const headResponse = await fetch(src, {
              method: "HEAD",
              mode: "no-cors",
              cache: "no-store",
              signal: abortController.signal,
            });
            // 如果能走到这里，说明资源存在，只是不允许 CORS，此时 response 的 type 为 'opaque'
            if (headResponse.type === "opaque") {
              // 明确记录这是 CORS 错误
              logger?.error("fetch-image-cors-error", error, {
                src,
                message: "Image resource exists but CORS check failed",
              });
              return;
            }
          } catch (headError) {
            // 忽略探测过程中的 abort
            if (headError instanceof Error && headError.name === "AbortError") {
              return;
            }
          }
        }

        // 普通错误日志
        logger?.error("fetch-image-error", error, {
          src,
          errorName: error instanceof Error ? error.name : "Unknown",
          errorMessage: error instanceof Error ? error.message : String(error),
          message: "General error when fetching image",
        });
      }
    };

    loadImage();

    // 清理函数
    return () => {
      isActive = false;
      abortController.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src, fallback]);

  return <Component {...imgProps} src={displaySrc} alt={alt} />;
};
