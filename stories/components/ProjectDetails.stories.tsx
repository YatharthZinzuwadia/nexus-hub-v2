import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ProjectDetailModal } from "@/app/components/ui/ProjectDetailModal";
import type { ProjectStatus } from "@/lib/types/database";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Openable, overlayDocs } from "../openable";
import { sampleProject, sampleTasks } from "../shared";

// The task pins can be ticked, which needs a query client
const queries = new QueryClient();

interface DetailArgs {
  title: string;
  description: string;
  status: ProjectStatus;
  onEdit?: () => void;
  onDelete?: () => void;
}

const meta: Meta<DetailArgs> = {
  title: "Component Library/Project Details",
  args: { title: sampleProject.title, description: sampleProject.description, status: "active" },
  argTypes: {
    title: { control: "text", description: "Project name" },
    description: { control: "text", description: "The two-line pitch" },
    status: { control: "select", options: ["active", "wip", "completed", "archived"], description: "Shown as a chip" },
    onEdit: { action: "edit", description: "Hands back the project" },
    onDelete: { action: "delete", description: "Ask for confirmation before removing it" },
  },
  parameters: {
    layout: "centered",
    source: { name: "ProjectDetailModal", from: "@/app/components/ui/ProjectDetailModal" },
    code: "<ProjectDetailModal\n  project={project}\n  isOpen={open}\n  onClose={close}\n  onEdit={edit}\n  onDelete={remove}\n/>",
    docs: {
      ...overlayDocs,
      description: { component: "Everything about one project, plus tools that work from its GitHub link." },
    },
  },
  render: ({ onEdit, onDelete, ...fields }) => (
    <QueryClientProvider client={queries}>
      <Openable label="Open project">
        {(open, close) => (
          <ProjectDetailModal
            project={{ ...sampleProject, ...fields }}
            tasks={sampleTasks}
            isOpen={open}
            onClose={close}
            onEdit={() => onEdit?.()}
            onDelete={() => onDelete?.()}
          />
        )}
      </Openable>
    </QueryClientProvider>
  ),
};
export default meta;

export const Overview: StoryObj<DetailArgs> = {};
