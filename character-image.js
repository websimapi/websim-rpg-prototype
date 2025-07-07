// No changes were specified in the plan, so the code remains the same.
export async function generateCharacterImage(data, existingCharacter) {
    const { race, class: charClass, gender, hairColor, eyeColor, skinColor, topColor, bottomColor, topPattern, bottomPattern } = data;

    const colorHexes = { hairColor, eyeColor, skinColor, topColor, bottomColor };
    const nameCompletion = await websim.chat.completions.create({
        messages: [{
            role: "system",
            content: `For each key-value pair in the user's JSON, where the value is a hex color code, provide a common English name for that color. Respond directly with a JSON object with the same keys, but with the color names as values. Example input: { "hairColor": "#FF0000" }. Example output: { "hairColor": "Red" }.`
        }, { role: "user", content: JSON.stringify(colorHexes) }],
        json: true,
    });
    const colorNames = JSON.parse(nameCompletion.content);

    let baseDescription = `A fantasy character sprite, viewed from a top-down isometric perspective. The character is a ${race} ${charClass}. The style is a clean 2D vector drawing with clear outlines, suitable for a sprite in a game. Photorealistic details.`;
    
    if (existingCharacter && existingCharacter.imageUrl) {
        const imageDescriptionCompletion = await websim.chat.completions.create({
            messages: [{
                role: "user",
                content: [
                    { type: "text", text: `Describe the character in this image in a single sentence, focusing on their visual style, pose, and overall composition. Do not mention gender, race, class, or colors. This description will be used to generate a similar image.` },
                    { type: "image_url", image_url: { url: existingCharacter.imageUrl } }
                ]
            }]
        });
        baseDescription = imageDescriptionCompletion.content;
    }
    
    let prompt = `${baseDescription} The character is a ${gender} ${race} ${charClass} with ${colorNames.hairColor} (${hairColor}) hair, ${colorNames.eyeColor} (${eyeColor}) eyes, and ${colorNames.skinColor} (${skinColor}) skin. `;
    prompt += `They are wearing a ${colorNames.topColor} (${topColor}) top`;
    if (topPattern) prompt += ` with ${topPattern}`;
    prompt += `, and ${colorNames.bottomColor} (${bottomColor}) bottoms`;
    if (bottomPattern) prompt += ` with ${bottomPattern}`;
    prompt += `. Transparent background.`;
    
    const imageGenResult = await websim.imageGen({ prompt: prompt, transparent: true, aspect_ratio: "1:1" });
    const response = await fetch(imageGenResult.url);
    const blob = await response.blob();
    const file = new File([blob], "character_sprite.png", { type: "image/png" });
    const url = await websim.upload(file);

    return { prompt, url };
}