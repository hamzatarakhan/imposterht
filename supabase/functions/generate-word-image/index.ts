import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { generateImage, GatewayError } from "@lovable.dev/ai-gateway";
import type {} from "./generated/models.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { word } = await req.json();
    if (!word) {
      return new Response(JSON.stringify({ error: "word is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await generateImage({
      model: "openai/gpt-image-2.5-sunburst",
      prompt: `Generate a photorealistic, ultra high resolution 4K image of "${word}". The image should be a stunning, detailed photograph with professional lighting and sharp focus. Clean background, no text or watermarks.`,
      size: "1024x1024",
      n: 1,
      output_format: "png",
    });
    const image = data.data?.[0];
    const imageUrl = image?.url || (image?.b64_json
      ? `data:image/png;base64,${image.b64_json}`
      : undefined);

    if (!imageUrl) {
      throw new Error("No image generated");
    }

    return new Response(JSON.stringify({ imageUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error:", error);
    if (error instanceof GatewayError && (error.httpStatus === 402 || error.httpStatus === 429)) {
      return new Response(JSON.stringify({
        error: error.httpStatus === 402 ? "no_credits" : "rate_limited",
        imageUrl: null,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Image generation failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
