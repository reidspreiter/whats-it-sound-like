<script lang="ts">
  import { Panel, useEdges, useNodes } from "@xyflow/svelte";

  import { Icon, IconButton, Loader } from "../components";
  import TextWithRename from "../components/TextWithRename.svelte";
  import { activeProject, keybinds, renameProject } from "../state";
  import { keybindFlags } from "../state";

  interface StatusBarProps {
    saveInProgress: boolean;
  }

  let { saveInProgress }: StatusBarProps = $props();

  const nodes = useNodes();
  const edges = useEdges();
</script>

<Panel position="bottom-left" class="wisl-status-bar">
  <TextWithRename
    text={activeProject.title}
    textProps={{
      style: "white-space: nowrap; max-width: 20ch; overflow: hidden; text-overflow: ellipsis; ",
    }}
    onRename={async (newName) => await renameProject(activeProject.id ?? "", newName)}
  />
  <p>|</p>
  <p style="display: flex;"><Icon name="speaker-hifi" />:{nodes.current.length}</p>
  <p style="display: flex;"><Icon name="path" />:{edges.current.length}</p>
</Panel>
<Panel position="bottom-right" class="wisl-status-bar">
  {#if saveInProgress}
    <Loader height="10px" width="20px" color="var(--color-text-primary)" />
  {/if}
  <IconButton
    name="speaker-slash"
    iconProps={{ color: keybindFlags.mute ? "var(--color-highlight-blue)" : undefined }}
    onclick={() => (keybindFlags.mute = !keybindFlags.mute)}
    description="Mute [{keybinds.mute[0]}]"
  />
</Panel>

<style>
  :global(.wisl-status-bar) {
    margin: 0;
    font-size: 10px;
    padding: 4px;
    display: flex;
    gap: 10px;
    align-items: center;
    white-space: nowrap;
  }
</style>
