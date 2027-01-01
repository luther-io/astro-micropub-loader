import { defineCollection } from "astro:content";
import { micropubLoader } from "@luther-io/astro-micropub-loader";
import { isDisplayImage } from "../../../shared/urls";

export const collections = {
  journal: defineCollection({ loader: micropubLoader({ allowImage: isDisplayImage }) }),
};
