import { useState } from "react";
import { Plus, Play, Pause, SkipForward, FileDown, Trash2 } from "lucide-react";
import type { MeetingDetail } from "@roundtable/shared";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea
} from "@/components/ui";

type HostControlsProps = {
  detail: MeetingDetail;
  onStart: () => Promise<void>;
  onAdvance: () => Promise<void>;
  onPause: () => Promise<void>;
  onFinish: () => Promise<void>;
  onExport: () => Promise<void>;
  onAddAnnotation: (content: string) => Promise<void>;
  onAddResource: (input: { type: "file" | "directory" | "url" | "text"; label: string; value: string; note?: string }) => Promise<void>;
  onDeprecateResource: (resourceId: string) => Promise<void>;
};

export function HostControls(props: HostControlsProps) {
  const [annotationOpen, setAnnotationOpen] = useState(false);
  const [resourceOpen, setResourceOpen] = useState(false);
  const [annotation, setAnnotation] = useState("");
  const [resource, setResource] = useState({
    type: "text" as const,
    label: "",
    value: "",
    note: ""
  });

  return (
    <>
      <Card className="border-white/60 bg-white/80 shadow-xl backdrop-blur-xl">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <Button onClick={props.onStart} disabled={props.detail.meeting.status !== "draft"}>
            <Play className="size-4" />
            开始会议
          </Button>
          <Button
            variant="secondary"
            onClick={props.onAdvance}
            disabled={!["ready", "reviewing"].includes(props.detail.meeting.status)}
          >
            <SkipForward className="size-4" />
            推进一轮
          </Button>
          <Button variant="outline" onClick={props.onPause}>
            <Pause className="size-4" />
            暂停
          </Button>
          <Button variant="outline" onClick={() => setAnnotationOpen(true)}>
            <Plus className="size-4" />
            批注
          </Button>
          <Button variant="outline" onClick={() => setResourceOpen(true)}>
            <Plus className="size-4" />
            资源
          </Button>
          <Button variant="outline" onClick={props.onExport}>
            <FileDown className="size-4" />
            导出
          </Button>
          <Button variant="destructive" onClick={props.onFinish}>
            <Trash2 className="size-4" />
            结束
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <Badge variant="outline">{props.detail.meeting.status}</Badge>
            <Badge variant="secondary">当前 {props.detail.meeting.currentPhase ?? "idle"}</Badge>
          </div>
        </CardContent>
      </Card>

      <Dialog open={annotationOpen} onOpenChange={setAnnotationOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新增主持人批注</DialogTitle>
            <DialogDescription>批注会在下一轮注入全部 agent 的上下文。</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 pt-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="annotation-content">内容</Label>
              <Textarea id="annotation-content" value={annotation} onChange={(event) => setAnnotation(event.target.value)} />
            </div>
            <Button
              onClick={async () => {
                await props.onAddAnnotation(annotation);
                setAnnotation("");
                setAnnotationOpen(false);
              }}
              disabled={!annotation.trim()}
            >
              保存批注
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={resourceOpen} onOpenChange={setResourceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新增资源</DialogTitle>
            <DialogDescription>支持 file、directory、url 与 text 四种类型。</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 pt-4">
            <div className="flex flex-col gap-2">
              <Label>资源类型</Label>
              <Select
                value={resource.type}
                onValueChange={(value: typeof resource.type) => setResource((current) => ({ ...current, type: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">text</SelectItem>
                  <SelectItem value="url">url</SelectItem>
                  <SelectItem value="file">file</SelectItem>
                  <SelectItem value="directory">directory</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="resource-label">名称</Label>
              <Input id="resource-label" value={resource.label} onChange={(event) => setResource((current) => ({ ...current, label: event.target.value }))} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="resource-value">内容 / 路径 / 链接</Label>
              <Textarea id="resource-value" value={resource.value} onChange={(event) => setResource((current) => ({ ...current, value: event.target.value }))} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="resource-note">备注</Label>
              <Input id="resource-note" value={resource.note} onChange={(event) => setResource((current) => ({ ...current, note: event.target.value }))} />
            </div>
            <Button
              onClick={async () => {
                await props.onAddResource(resource);
                setResource({ type: "text", label: "", value: "", note: "" });
                setResourceOpen(false);
              }}
              disabled={!resource.label.trim() || !resource.value.trim()}
            >
              保存资源
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
