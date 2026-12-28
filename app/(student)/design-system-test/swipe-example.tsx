"use client";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { SwipeCarousel } from "@/components/ui/swipe-carousel";

const slides = [
  { id: "plan", label: "Plan", description: "Choose a topic for your next study session." },
  { id: "study", label: "Study", description: "Review a chapter and work through an example." },
  { id: "practice", label: "Practice", description: "Try a question and review the feedback." },
].map(({ id, label, description }) => ({
  id,
  label,
  content: <Card>
    <CardHeader><CardTitle as="h3">{label}</CardTitle></CardHeader>
    <CardBody>{description}</CardBody>
  </Card>,
}));

export function SwipeExample() {
  return <Card>
    <CardHeader title="Swipe interactions" description="Swipe horizontally or use the previous and next controls."/>
    <CardBody><SwipeCarousel label="Study workflow" slides={slides}/></CardBody>
  </Card>;
}
