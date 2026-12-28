<script lang="ts">
  const paths = {
    tana: 'M4 6.5h16V20H4zM4 10.5h16M8 3.5v4M16 3.5v4M8.5 15l2.3 2.3 4.7-4.6',
    trenn: 'M7 6.5v11M17 6.5v11M3.5 9v6M20.5 9v6M7 12h10',
    toit: 'M4.5 10h15v6.5a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3zM2 12h2.5M19.5 12H22M9 3.5v3M12 3.5v3M15 3.5v3',
    pood: 'M3 9.5h18l-2 10.5H5zM7.5 9.5 11 3.5M16.5 9.5 13 3.5M9.5 13v3.5M14.5 13v3.5',
    seaded: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.7v4.6M9 14.7v4.6',
    tagasi: 'M14.5 5.5 8 12l6.5 6.5',
  }
  let { name }: { name: keyof typeof paths } = $props()
</script>

<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={paths[name]} />
</svg>
