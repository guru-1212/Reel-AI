package com.reelstory

import org.junit.Assert.assertEquals
import org.junit.Test

class AppAssetsTest {
    @Test
    fun rootIsIndex() = assertEquals(listOf("index.html"), AppAssets.candidates(""))

    @Test
    fun pagesMapToHtml() = assertEquals(listOf("projects", "projects.html", "projects/index.html"), AppAssets.candidates("projects"))

    @Test
    fun filesAreServedAsIs() = assertEquals(listOf("_next/static/chunks/a.js"), AppAssets.candidates("_next/static/chunks/a.js"))

    @Test
    fun segmentPrefetchFiles() {
        assertEquals("projects/__next.!KGFwcCk/projects/__PAGE__.txt", AppAssets.segmentFile("projects/__next.!KGFwcCk.projects.__PAGE__.txt"))
        assertEquals("__next.!KGFwcCk/__PAGE__.txt", AppAssets.segmentFile("__next.!KGFwcCk.__PAGE__.txt"))
        assertEquals("editor/open/__next.editor/\$d\$id/__PAGE__.txt", AppAssets.segmentFile("editor/open/__next.editor.\$d\$id.__PAGE__.txt"))
        assertEquals(null, AppAssets.segmentFile("__next._tree.txt"))
    }

    @Test
    fun noPathTraversal() = assertEquals(emptyList<String>(), AppAssets.candidates("../secret"))

    @Test
    fun mimeTypes() {
        assertEquals("text/javascript", AppAssets.mimeOf("_next/static/a.js"))
        assertEquals("text/html", AppAssets.mimeOf("index.html"))
        assertEquals("model/gltf-binary", AppAssets.mimeOf("models/people/a.glb"))
        assertEquals("font/woff2", AppAssets.mimeOf("fonts/Inter.woff2"))
    }
}
