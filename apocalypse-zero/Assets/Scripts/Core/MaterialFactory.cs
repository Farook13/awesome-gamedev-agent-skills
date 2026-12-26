using UnityEngine;
using UnityEngine.Rendering;

namespace ApocalypseZero.Core
{
    /// <summary>
    /// Shader/material helpers that work in a build as well as in the editor.
    /// <para>
    /// The game runs on the <b>Built-in pipeline</b> by default so a fresh clone
    /// (and CI) renders immediately: the Standard shader is always included in
    /// player builds, whereas <c>Shader.Find("Universal Render Pipeline/Lit")</c>
    /// returns null in a build unless the URP asset is set up and the shader is
    /// included. When URP <i>is</i> active (Apocalypse Zero > Setup URP) the URP
    /// shaders are used instead.
    /// </para>
    /// </summary>
    public static class MaterialFactory
    {
        public static Shader LitShader
        {
            get
            {
                if (GraphicsSettings.currentRenderPipeline != null)
                {
                    var urp = Shader.Find("Universal Render Pipeline/Lit");
                    if (urp != null) return urp;
                }
                return Shader.Find("Standard");
            }
        }

        public static Shader UnlitShader
        {
            get
            {
                if (GraphicsSettings.currentRenderPipeline != null)
                {
                    var urp = Shader.Find("Universal Render Pipeline/Unlit");
                    if (urp != null) return urp;
                }
                return Shader.Find("Unlit/Color");
            }
        }

        public static Material Lit(Color color)
        {
            var m = new Material(LitShader);
            m.color = color;
            return m;
        }

        public static Material Unlit(Color color)
        {
            var m = new Material(UnlitShader);
            m.color = color;
            return m;
        }

        /// <summary>
        /// Switches a material to alpha blending. There is no
        /// <c>Material.transparent</c> property in Unity — transparency is a set
        /// of blend state, render-queue and shader-keyword changes.
        /// </summary>
        public static void MakeTransparent(Material m)
        {
            if (m == null) return;

            m.SetOverrideTag("RenderType", "Transparent");
            m.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
            m.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
            m.SetFloat("_ZWrite", 0f);
            m.DisableKeyword("_ALPHATEST_ON");
            m.EnableKeyword("_ALPHABLEND_ON");
            m.DisableKeyword("_ALPHAPREMULTIPLY_ON");

            // URP Lit: _Surface 1 = transparent, plus its transparency keyword.
            m.SetFloat("_Surface", 1f);
            m.SetFloat("_Blend", 0f);
            m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");

            m.renderQueue = (int)RenderQueue.Transparent;
        }
    }
}
