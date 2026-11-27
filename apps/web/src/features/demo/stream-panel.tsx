"use client";

import { Button } from "@/components/ui/button";
import { Play, Radio, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { startDemoStream, type StreamMode } from "./stream";

type StreamStatus = "idle" | "running" | "done" | "cancelled" | "error";

const statusLabels: Record<StreamStatus, string> = {
  idle: "待连接",
  running: "接收中",
  done: "已完成",
  cancelled: "已取消",
  error: "已失败",
};

export function StreamPanel() {
  const [status, setStatus] = useState<StreamStatus>("idle");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      const current = active.current;
      active.current = null;
      current?.abort();
    },
    [],
  );

  async function run(mode: StreamMode) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setOutput("");
    setError("");
    setStatus("running");

    try {
      // 流式输出属于当前组件；旧连接的回调不应写入新一轮输出或卸载后的页面。
      await startDemoStream(mode, controller.signal, (chunk) => {
        if (active.current === controller)
          setOutput((previous) => previous + chunk);
      });
      if (active.current === controller) setStatus("done");
    } catch (cause) {
      if (active.current !== controller) return;
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "演示连接失败。");
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  function cancel() {
    const current = active.current;
    if (!current) return;
    active.current = null;
    current.abort();
    setStatus("cancelled");
  }

  const running = status === "running";
  return (
    <section className="panel demo-panel" aria-labelledby="stream-title">
      <div className="demo-panel-header">
        <span className="feature-icon">
          <Radio size={20} aria-hidden="true" />
        </span>
        <div>
          <p className="eyebrow">02 / SERVER-SENT EVENTS</p>
          <h2 id="stream-title">SSE 流式输出</h2>
        </div>
      </div>
      <p>用 POST 建立连接，逐段接收固定文本。没有上传数据，也不会调用模型。</p>
      <div className="stream-terminal">
        <div className="terminal-header">
          <span>模拟事件输出</span>
          <span role="status" className="terminal-status" data-state={status}>
            {statusLabels[status]}
          </span>
        </div>
        <pre aria-label="流式输出">
          {output ||
            (running ? "等待首个事件…" : "开始演示后，事件内容将在这里显示。")}
        </pre>
      </div>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <div className="demo-footer">
        <Button
          type="button"
          disabled={running}
          onClick={() => void run("success")}
        >
          <Play aria-hidden="true" /> 开始推送
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!running}
          onClick={cancel}
        >
          <Square aria-hidden="true" /> 取消
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={running}
          onClick={() => void run("error")}
        >
          模拟失败
        </Button>
      </div>
    </section>
  );
}
