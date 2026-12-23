<script setup lang="ts">
import { ref } from 'vue'
import { GroupField } from '@/components/ui/group-field'
import ExampleGroup from '../parts/ExampleGroup.vue'
import LabelColumn from '../parts/LabelColumn.vue'
import StateExample from '../parts/StateExample.vue'

// The card's groups (components/GroupField/preview.html): John's Strength & Mobility tracker.
const groups = [
  { name: 'Push Ups', size: 4 },
  { name: 'Hangs', size: 2 },
]
const archer = ref('')
const lizard = ref('Push Ups')
</script>

<!-- The card's states (components/GroupField/preview.html): live, so typing offers the groups. -->
<template>
  <ExampleGroup title="On the activity page">
    <StateExample state="Empty: type, or ↓ for the groups">
      <GroupField
        id="sg-group-field-empty"
        :value="archer"
        :groups="groups"
        @change="(name) => (archer = name)"
      />
    </StateExample>
    <StateExample state="In a group">
      <GroupField
        id="sg-group-field-set"
        :value="lizard"
        :groups="groups"
        @change="(name) => (lizard = name)"
      />
    </StateExample>
    <StateExample state="A new activity before its name">
      <GroupField id="sg-group-field-disabled" value="" :groups="groups" disabled />
    </StateExample>
    <StateExample state="Beside its label, on an activity’s page (K321)">
      <LabelColumn>
        <GroupField
          id="sg-group-field-beside"
          :value="lizard"
          :groups="groups"
          @change="(name) => (lizard = name)"
        />
      </LabelColumn>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="After the activity’s name, no label (K407)">
    <StateExample state="In a group: in brackets, the name’s serif at its size; press to edit">
      <div class="flex flex-wrap items-baseline gap-x-[max(10px,calc(var(--u)*10))]">
        <span class="title-1 text-(length:--fs-title) leading-[1.15] text-ink">Lizard crawl</span>
        <GroupField
          id="sg-group-field-name-set"
          place="name"
          :value="lizard"
          :groups="groups"
          @change="(name) => (lizard = name)"
        />
      </div>
    </StateExample>
    <StateExample state="In no group: “Add to a group” in the sans at the text size">
      <div class="flex flex-wrap items-baseline gap-x-[max(10px,calc(var(--u)*10))]">
        <span class="title-1 text-(length:--fs-title) leading-[1.15] text-ink">Archer push-up</span>
        <GroupField
          id="sg-group-field-name-empty"
          place="name"
          :value="archer"
          :groups="groups"
          @change="(name) => (archer = name)"
        />
      </div>
    </StateExample>
    <StateExample state="A new activity before its name">
      <div class="flex flex-wrap items-baseline gap-x-[max(10px,calc(var(--u)*10))]">
        <span class="title-1 text-(length:--fs-title) leading-[1.15] text-ink-secondary"
          >Activity name</span
        >
        <GroupField
          id="sg-group-field-name-disabled"
          place="name"
          value=""
          :groups="groups"
          disabled
        />
      </div>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="In the Group section, no label (K408)">
    <StateExample state="In a group">
      <GroupField
        id="sg-group-field-section-set"
        place="section"
        :value="lizard"
        :groups="groups"
        @change="(name) => (lizard = name)"
      />
    </StateExample>
    <StateExample state="Empty">
      <GroupField
        id="sg-group-field-section-empty"
        place="section"
        :value="archer"
        :groups="groups"
        @change="(name) => (archer = name)"
      />
    </StateExample>
  </ExampleGroup>
</template>
