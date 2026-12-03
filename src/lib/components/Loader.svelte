<script lang="ts">
  interface LoaderProps {
    color?: string;
    height?: string;
    width?: string;
  }

  let {
    color = "var(--color-highlight-blue)",
    height = "80px",
    width = "100px",
  }: LoaderProps = $props();
</script>

<div
  class="loader"
  style:--loader-width={width}
  style:--loader-height={height}
  style:--loader-color={color}
></div>

<style>
  @keyframes roll {
    0% {
      background-size: 10% 6%;
    }
    12% {
      background-size:
        10% 100%,
        10% 6%,
        10% 6%,
        10% 6%,
        10% 6%,
        10% 6%;
    }
    23% {
      background-size:
        10% 35%,
        10% 100%,
        10% 6%,
        10% 6%,
        10% 6%,
        10% 6%;
    }
    34% {
      background-size:
        10% 12%,
        10% 35%,
        10% 100%,
        10% 6%,
        10% 6%,
        10% 6%;
    }
    45% {
      background-size:
        10% 6%,
        10% 12%,
        10% 35%,
        10% 100%,
        10% 6%,
        10% 6%;
    }
    56% {
      background-size:
        10% 6%,
        10% 6%,
        10% 12%,
        10% 35%,
        10% 100%,
        10% 6%;
    }
    67% {
      background-size:
        10% 6%,
        10% 6%,
        10% 6%,
        10% 12%,
        10% 35%,
        10% 100%;
    }
    78% {
      background-size:
        10% 6%,
        10% 6%,
        10% 6%,
        10% 6%,
        10% 12%,
        10% 35%;
    }
    89% {
      background-size:
        10% 6%,
        10% 6%,
        10% 6%,
        10% 6%,
        10% 6%,
        10% 12%;
    }
    100% {
      background-size: 10% 6%;
    }
  }
  .loader {
    width: var(--loader-width);
    height: var(--loader-height);
    background-repeat: no-repeat;
    background-image:
      linear-gradient(var(--loader-color) 100%, transparent 0),
      linear-gradient(var(--loader-color) 100%, transparent 0),
      linear-gradient(var(--loader-color) 100%, transparent 0),
      linear-gradient(var(--loader-color) 100%, transparent 0),
      linear-gradient(var(--loader-color) 100%, transparent 0),
      linear-gradient(var(--loader-color) 100%, transparent 0);
    background-position:
      0px center,
      20% center,
      40% center,
      60% center,
      80% center,
      100% center;
    animation: roll 1s linear infinite alternate;
  }
</style>
